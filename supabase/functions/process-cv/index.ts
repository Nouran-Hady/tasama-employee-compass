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
    const linkedinProfileData = formData.get('linkedinProfileData') as string;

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

    // Step 3: Process CV and LinkedIn data with OpenAI
    const cvBase64 = btoa(String.fromCharCode(...new Uint8Array(cvBuffer)));
    
    // Parse LinkedIn profile data if provided
    let linkedinData = null;
    if (linkedinProfileData) {
      try {
        linkedinData = JSON.parse(linkedinProfileData);
        console.log('LinkedIn profile data received');
      } catch (error) {
        console.error('Error parsing LinkedIn data:', error);
      }
    }
    
    // If LinkedIn URL is provided but no profile data, extract info from URL using GPT
    if (linkedinUrl && !linkedinData) {
      console.log('Extracting LinkedIn profile info from URL:', linkedinUrl);
      
      const linkedinExtractionPrompt = `Extract professional information from this LinkedIn profile URL. 
      Analyze the URL and provide as much professional information as you can determine or reasonably infer.
      
      LinkedIn URL: ${linkedinUrl}
      
      Return ONLY valid JSON with this structure:
      {
        "personal": {
          "fullName": "string or null",
          "email": "string or null",
          "phone": "string or null"
        },
        "employment": {
          "currentJobTitle": "string or null",
          "company": "string or null"
        },
        "profileExtracted": true,
        "sourceUrl": "${linkedinUrl}"
      }
      
      If you cannot extract specific information, use null values. Focus on what can be reasonably determined from the URL structure or common LinkedIn patterns.`;
      
      try {
        const linkedinResponse = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o',
            messages: [
              { role: 'system', content: 'You are an expert at extracting professional information from LinkedIn profile URLs. Provide structured data based on available information.' },
              { role: 'user', content: linkedinExtractionPrompt }
            ],
            max_tokens: 500,
            temperature: 0.1,
          }),
        });

        if (linkedinResponse.ok) {
          const linkedinResult = await linkedinResponse.json();
          const linkedinContent = linkedinResult.choices[0].message.content;
          
          try {
            linkedinData = JSON.parse(linkedinContent);
            console.log('LinkedIn profile info extracted from URL:', linkedinData);
          } catch (parseError) {
            console.error('Failed to parse LinkedIn extraction response:', parseError);
          }
        } else {
          console.error('LinkedIn extraction API error:', await linkedinResponse.text());
        }
      } catch (linkedinError) {
        console.error('Error extracting LinkedIn profile from URL:', linkedinError);
      }
    }
    
    const systemPrompt = `You are an expert CV and LinkedIn profile data extraction AI. Extract and merge information from CV and LinkedIn profile data into JSON format.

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
            "responsibilities": ["string", "string"],
            "source": "CV|LinkedIn|Both"
          }
        ]
      },
      "education": [
        {
          "degree": "string",
          "institution": "string",
          "graduationYear": "YYYY or null",
          "field": "string or null",
          "source": "CV|LinkedIn|Both"
        }
      ],
      "skills": [
        {
          "name": "string",
          "level": 1-5,
          "category": "Technical|Soft|Language",
          "source": "CV|LinkedIn|Both"
        }
      ],
      "summary": "A 2-3 sentence professional summary of the candidate",
      "dataSources": ["CV", "LinkedIn"]
    }

    MERGING RULES:
    1. Prioritize LinkedIn data for contact information and current roles
    2. Merge employment history chronologically, marking duplicates
    3. Combine skills from both sources, avoiding duplicates
    4. Create a comprehensive summary incorporating both sources
    5. If information conflicts, prefer the more recent or detailed source
    6. Mark the source of each data point for transparency

    Extract as much information as possible. For skill levels, estimate based on context (1=Beginner, 2=Basic, 3=Intermediate, 4=Advanced, 5=Expert).
    Ensure all dates are in consistent format. If information is missing, use null values.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { 
        role: 'user', 
        content: [
          {
            type: 'text',
            text: `Extract and merge all information from this CV/Resume${linkedinData ? ' and LinkedIn profile data' : ''}:

CV Content:
${linkedinData ? `LinkedIn Profile Data:
${JSON.stringify(linkedinData, null, 2)}

LinkedIn URL: ${linkedinUrl || 'Not provided'}` : `LinkedIn URL provided: ${linkedinUrl || 'Not provided'}`}`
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

    // Step 5: Insert skills into skills table with proper source tracking
    if (extractedData.skills && extractedData.skills.length > 0) {
      const skillsToInsert = extractedData.skills.map((skill: any) => ({
        user_id: user.id,
        cv_document_id: cvDocument.id,
        skill_name: skill.name,
        skill_level: skill.level,
        data_source: skill.source || 'CV'
      }));

      const { error: skillsError } = await supabase
        .from('skills')
        .insert(skillsToInsert);

      if (skillsError) {
        console.error('Skills insert error:', skillsError);
        // Don't throw error as CV processing is still successful
      }
    }

    // Step 6: Create or update profile with LinkedIn integration
    const dataSources = extractedData.dataSources || ['CV'];
    const hasLinkedInData = linkedinData !== null;
    
    const profileData = {
      user_id: user.id,
      full_name: extractedData.personal?.fullName,
      email: extractedData.personal?.email,
      phone: extractedData.personal?.phone,
      date_of_birth: extractedData.personal?.dateOfBirth,
      nationality: extractedData.personal?.nationality,
      job_title: extractedData.employment?.desiredJobTitle || extractedData.employment?.currentJobTitle,
      linkedin_url: linkedinUrl || null,
      linkedin_connected: hasLinkedInData,
      linkedin_profile_data: linkedinData,
      data_sources: dataSources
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