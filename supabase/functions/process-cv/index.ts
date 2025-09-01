import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

// Initialize Supabase client with service role key for admin operations
const supabase = createClient(supabaseUrl!, supabaseServiceKey!);

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get the authorization header
    const authorization = req.headers.get('Authorization');
    if (!authorization) {
      throw new Error('Authorization header is required');
    }

    // Create a supabase client with the user's session
    const supabaseAuth = createClient(
      supabaseUrl!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authorization } } }
    );

    // Get the current user
    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !user) {
      throw new Error('Authentication failed');
    }

    const formData = await req.formData();
    const cvFile = formData.get('cv') as File;
    const nationalIdFile = formData.get('nationalId') as File;
    const linkedinUrl = formData.get('linkedinUrl') as string;

    if (!cvFile) {
      throw new Error('CV file is required');
    }

    console.log('Processing CV for user:', user.id);

    // Step 1: Upload files to Supabase Storage
    const cvBuffer = await cvFile.arrayBuffer();
    const cvFileName = `${user.id}/cv-${Date.now()}-${cvFile.name}`;
    
    const { data: cvUpload, error: cvUploadError } = await supabase.storage
      .from('cv-documents')
      .upload(cvFileName, cvBuffer, {
        contentType: cvFile.type,
        upsert: false
      });

    if (cvUploadError) {
      console.error('CV upload error:', cvUploadError);
      throw new Error('Failed to upload CV file');
    }

    // Get the public URL for the uploaded file
    const { data: cvUrl } = supabase.storage
      .from('cv-documents')
      .getPublicUrl(cvFileName);

    // Step 2: Insert CV document record
    const { data: cvDocument, error: cvDocError } = await supabase
      .from('cv_documents')
      .insert({
        user_id: user.id,
        filename: cvFile.name,
        file_url: cvUrl.publicUrl,
        file_size: cvFile.size,
        file_type: cvFile.type,
        processing_status: 'processing'
      })
      .select()
      .single();

    if (cvDocError) {
      console.error('CV document insert error:', cvDocError);
      throw new Error('Failed to create CV document record');
    }

    // Step 3: Process CV with OpenAI
    const cvBase64 = btoa(String.fromCharCode(...new Uint8Array(cvBuffer)));
    
    const systemPrompt = `You are an expert CV data extraction AI. Extract and structure information from the CV into JSON format.

    Return ONLY valid JSON with this exact structure:
    {
      "personal": {
        "fullName": "string",
        "email": "string", 
        "phone": "string",
        "dateOfBirth": "YYYY-MM-DD or null",
        "nationality": "string or null",
        "address": "string or null"
      },
      "employment": {
        "desiredJobTitle": "string or null",
        "currentJobTitle": "string or null",
        "experience": [
          {
            "company": "string",
            "position": "string", 
            "startDate": "YYYY-MM-DD or YYYY-MM or YYYY",
            "endDate": "YYYY-MM-DD or YYYY-MM or YYYY or 'Present'",
            "responsibilities": ["string", "string"]
          }
        ]
      },
      "education": [
        {
          "degree": "string",
          "institution": "string",
          "graduationYear": "YYYY or null",
          "field": "string or null"
        }
      ],
      "skills": [
        {
          "name": "string",
          "level": 1-5,
          "category": "Technical|Soft|Language"
        }
      ],
      "summary": "A 2-3 sentence professional summary of the candidate"
    }

    Extract as much information as possible. For skill levels, estimate based on context (1=Beginner, 2=Basic, 3=Intermediate, 4=Advanced, 5=Expert).
    Ensure all dates are in consistent format. If information is missing, use null values.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { 
        role: 'user', 
        content: [
          {
            type: 'text',
            text: 'Extract all information from this CV/Resume:'
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:${cvFile.type};base64,${cvBase64}`
            }
          }
        ]
      }
    ];

    console.log('Calling OpenAI API...');

    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: messages,
        max_tokens: 2000,
        temperature: 0.1,
      }),
    });

    if (!openaiResponse.ok) {
      console.error('OpenAI API error:', await openaiResponse.text());
      throw new Error('OpenAI processing failed');
    }

    const openaiData = await openaiResponse.json();
    const extractedContent = openaiData.choices[0].message.content;
    
    console.log('OpenAI response:', extractedContent);

    // Parse the JSON response
    let extractedData;
    try {
      extractedData = JSON.parse(extractedContent);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response:', parseError);
      throw new Error('Failed to parse CV data');
    }

    // Step 4: Update CV document with extracted data
    const { error: updateError } = await supabase
      .from('cv_documents')
      .update({
        extracted_data: extractedData,
        summary: extractedData.summary,
        processing_status: 'completed'
      })
      .eq('id', cvDocument.id);

    if (updateError) {
      console.error('CV document update error:', updateError);
      throw new Error('Failed to update CV document');
    }

    // Step 5: Insert skills into skills table
    if (extractedData.skills && extractedData.skills.length > 0) {
      const skillsToInsert = extractedData.skills.map((skill: any) => ({
        user_id: user.id,
        cv_document_id: cvDocument.id,
        skill_name: skill.name,
        skill_level: skill.level,
        source: 'CV'
      }));

      const { error: skillsError } = await supabase
        .from('skills')
        .insert(skillsToInsert);

      if (skillsError) {
        console.error('Skills insert error:', skillsError);
        // Don't throw error as CV processing is still successful
      }
    }

    // Step 6: Create or update profile
    const profileData = {
      user_id: user.id,
      full_name: extractedData.personal?.fullName,
      email: extractedData.personal?.email,
      phone: extractedData.personal?.phone,
      date_of_birth: extractedData.personal?.dateOfBirth,
      nationality: extractedData.personal?.nationality,
      job_title: extractedData.employment?.desiredJobTitle || extractedData.employment?.currentJobTitle,
      linkedin_url: linkedinUrl || null
    };

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(profileData, { onConflict: 'user_id' });

    if (profileError) {
      console.error('Profile upsert error:', profileError);
      // Don't throw error as CV processing is still successful
    }

    console.log('CV processing completed successfully');

    return new Response(JSON.stringify({
      success: true,
      data: extractedData,
      cvDocumentId: cvDocument.id
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in process-cv function:', error);
    return new Response(JSON.stringify({ 
      error: error.message || 'Internal server error'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});