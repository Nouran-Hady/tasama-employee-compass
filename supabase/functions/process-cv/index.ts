import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

serve(async (req) => {
  console.log('🚀 process-cv function called');
  console.log('📋 Request method:', req.method);
  console.log('🌐 Request headers:', Object.fromEntries(req.headers.entries()));
  
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    console.log('✅ Handling CORS preflight request');
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('🔐 Validating environment variables...');
    // Validate required environment variables
    if (!openAIApiKey) {
      console.error('❌ OpenAI API key not configured');
      throw new Error('OpenAI API key not configured');
    }
    if (!azureDocumentIntelligenceKey) {
      console.error('❌ Azure Document Intelligence API key not configured');
      throw new Error('Azure Document Intelligence API key not configured');
    }
    console.log('✅ Environment variables validated');

    console.log('🔌 Creating Supabase client...');
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Get user from request
    console.log('🔐 Checking authentication...');
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('❌ Authorization header missing');
      throw new Error('Authorization header missing');
    }
    console.log('✅ Authorization header present');
    
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      console.error('❌ Authentication error:', userError);
      throw new Error('Unauthorized');
    }
    console.log('✅ User authenticated:', user.id);

    // Parse JSON body instead of FormData
    console.log('📥 Parsing request body...');
    let body;
    try {
      const text = await req.text();
      console.log('📄 Raw request text length:', text.length);
      if (!text || text.length === 0) {
        throw new Error('Request body is empty');
      }
      body = JSON.parse(text);
    } catch (parseError) {
      console.error('❌ JSON parsing error:', parseError);
      console.error('Request content-type:', req.headers.get('content-type'));
      throw new Error(`Failed to parse request body: ${parseError.message}`);
    }
    console.log('📋 Request data received:', {
      hasCvFile: !!body.cvFile,
      cvFileName: body.cvFile?.name,
      cvFileSize: body.cvFile?.size,
      hasLinkedInUrl: !!body.linkedinUrl,
      linkedinUrl: body.linkedinUrl
    });
    console.log('Request body keys:', Object.keys(body));

    const cvFileData = body.cvFile;
    const linkedinUrl = body.linkedinUrl;

    console.log('CV file data:', cvFileData ? 'present' : 'none');
    console.log('LinkedIn URL:', linkedinUrl || 'none');

    let extractedData = {};

    // Process CV file if provided
    if (cvFileData && cvFileData.data) {
      console.log('Processing CV file:', cvFileData.name);
      
      try {
        // Convert base64 back to File for Azure Document Intelligence
        const binaryString = atob(cvFileData.data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        const file = new File([bytes], cvFileData.name, { type: cvFileData.type });
        
        // Extract text from CV using Azure Document Intelligence
        const extractedText = await extractTextFromDocument(file);
        console.log('Extracted text length:', extractedText.length);
        
        const cvData = await extractDataWithGPT(extractedText, 'CV');
        extractedData = { ...extractedData, ...cvData };
        console.log('CV data extracted successfully');
        
      } catch (error) {
        console.error('Error processing CV file:', error);
        throw new Error(`Failed to process CV: ${error.message}`);
      }
    }

    // Process LinkedIn URL if provided
    if (linkedinUrl) {
      console.log('Processing LinkedIn URL...');
      
      try {
        // For LinkedIn URL, we'll pass the URL as content and let GPT know it's a LinkedIn profile
        const linkedinData = await extractDataWithGPT(`LinkedIn Profile URL: ${linkedinUrl}`, 'LinkedIn');
        
        // Merge LinkedIn data with CV data, giving preference to CV data for conflicts
        extractedData = mergeExtractedData(extractedData, linkedinData);
        console.log('LinkedIn data processed successfully');
      } catch (error) {
        console.error('Error processing LinkedIn URL:', error);
        // Don't throw here, continue with CV data only
      }
    }

    // Store the processed data in the database
    if (extractedData && Object.keys(extractedData).length > 0) {
      console.log('Storing extracted data in database...');
      
      // Store structured employee results
      const { data: employeeResult, error: resultError } = await supabase
        .from('employee_results')
        .insert({
          user_id: user.id,
          structured_data: extractedData,
          processing_status: 'completed',
        })
        .select()
        .single();

      if (resultError) {
        console.error('Database error storing results:', resultError);
        throw resultError;
      }

      // Store CV document record for tracking
      const { error: cvError } = await supabase
        .from('cv_documents')
        .insert({
          user_id: user.id,
          filename: cvFileData?.name || 'unknown',
          file_size: cvFileData?.size || 0,
          file_type: cvFileData?.type || 'unknown',
          file_url: 'processed',
          extracted_data: extractedData,
          processing_status: 'completed',
        });

      if (cvError) {
        console.error('Database error storing CV document:', cvError);
        // Don't throw here as the main processing succeeded
      }

      // Store basic profile data for compatibility
      const identityData = extractedData['Identity & Contact'] || {};
      const employmentData = extractedData['Role & Employment'] || {};
      
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({
          user_id: user.id,
          full_name: identityData['Full legal name'] || '',
          email: identityData['Email']?.['Work'] || identityData['Email']?.['Personal'] || '',
          phone: identityData['Phone'] || '',
          nationality: identityData['Nationality'] || '',
          date_of_birth: identityData['Date of birth'] ? new Date(identityData['Date of birth']).toISOString().split('T')[0] : null,
          job_title: employmentData['Current job title'] || '',
          department: employmentData['Department'] || '',
          employment_type: employmentData['Employment type'] || '',
          start_date: employmentData['Start date'] ? new Date(employmentData['Start date']).toISOString().split('T')[0] : null,
        });

      if (profileError) {
        console.error('Profile error:', profileError);
        // Don't throw here as the main processing succeeded
      }

      // Store technical skills
      const skillsData = extractedData['Skills & Tools']?.['Technical skills'] || [];
      if (Array.isArray(skillsData)) {
        for (const skill of skillsData) {
          if (skill.Skill) {
            await supabase
              .from('skills')
              .insert({
                user_id: user.id,
                skill_name: skill.Skill || '',
                skill_level: skill['Proficiency (1-5)'] ? parseInt(skill['Proficiency (1-5)']) || 1 : 1,
                source: 'CV',
                data_source: 'CV'
              });
          }
        }
      }

      console.log('Data processing completed successfully');
    }

    console.log('Successfully processed and stored data');

    return new Response(JSON.stringify({ 
      success: true, 
      data: extractedData
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in process-cv function:', error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function extractDataWithGPT(content: string, source: string): Promise<any> {
  if (!openAIApiKey) {
    throw new Error('OpenAI API key not configured');
  }

  const prompt = `You are an AI assistant specialized in Employee 360° data extraction.  
Your task is to extract structured employee data from the provided document (e.g., CV, resume, HR profile) and return the result in a *clean, well-formatted JSON structure*.  
The JSON should strictly follow the fields below, marking each as *Required* or *Optional/With Consent* exactly as defined.  
If data is missing, leave the value as an empty string ("") or an empty array [].

⚠ IMPORTANT RULES:
- Do NOT summarize, rewrite, or modify data. Keep it EXACTLY as in the source.
- Return dates in YYYY-MM-DD format if available.
- If a field does not exist, leave it empty ("").
- Include all roles, certifications, and projects — do NOT skip anything.
- Always return a single valid JSON object.

-------------------------
OUTPUT JSON STRUCTURE:
-------------------------

{
  "Identity & Contact": {
    "Full legal name": "",
    "Preferred name": "",
    "Date of birth": "",
    "Nationality": "",
    "National ID number & issuer": "",
    "Passport number & expiry": "",
    "Email": {
      "Work": "",
      "Personal": ""
    },
    "Phone": "",
    "Address": {
      "City": "",
      "Governorate/State": "",
      "Country": "",
      "Postal Code": ""
    }
  },
  "Role & Employment": {
    "Current job title": "",
    "Department": "",
    "Manager": "",
    "Employment type": "",
    "Start date": "",
    "Probation end date": "",
    "Work location": "",
    "Shift": "",
    "Work eligibility / visa status": ""
  },
  "Career History": [
    {
      "Company": "",
      "Title": "",
      "Start date": "",
      "End date": "",
      "Responsibilities": [],
      "Achievements": []
    }
  ],
  "Manager/Supervisor References": [
    {
      "Name": "",
      "Email": ""
    }
  ],
  "Education & Credentials": {
    "Degrees": [
      {
        "Institution": "",
        "Major": "",
        "Level": "",
        "Graduation Year": ""
      }
    ],
    "Certifications": [
      {
        "Name": "",
        "Issuer": "",
        "ID": "",
        "Validity": "",
        "Expiry": "",
        "Evidence": ""
      }
    ],
    "Licenses/Regulatory Registrations": []
  },
  "Skills & Tools": {
    "Technical skills": [
      {
        "Skill": "",
        "Proficiency (1-5)": ""
      }
    ],
    "Business/Soft skills": [],
    "Tools used": []
  },
  "Compliance & Security": {
    "Background check status/date": "",
    "Sanctions/PEP screening result": "",
    "NDA signed date/version": "",
    "Security training completion/certifications": [],
    "Equipment/assets assigned": []
  },
  "Availability & Work Patterns": {
    "Preferred working hours/timezone": "",
    "On-call eligibility": "",
    "Travel readiness %": ""
  },
  "Health & Safety": {
    "Fitness-for-work attestation": "",
    "PPE sizing": ""
  },
  "Emergency & Payroll-lite": {
    "Emergency contacts": [
      {
        "Name": "",
        "Relation": "",
        "Phone": "",
        "Locality": ""
      }
    ],
    "Bank details": {
      "IBAN": "",
      "SWIFT": ""
    },
    "Tax ID": ""
  },
  "Public Social/Professional": {
    "LinkedIn profile": "",
    "GitHub/Portfolio/Behance": ""
  },
  "Personal": {
    "Marital status": "",
    "Dependents count": "",
    "Accessibility accommodations needed": ""
  }
}

-------------------------
INSTRUCTIONS:
-------------------------
1. Use only the data in the provided CV, resume, or profile.
2. Do not infer or guess missing data.
3. Always return the result as one valid JSON object.
4. Follow the required vs optional tagging based on the provided policies.

Now, here is the document content:

${content}`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          { 
            role: 'user', 
            content: prompt
          }
        ],
        temperature: 0.1,
        max_tokens: 4000
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    const extractedText = data.choices[0].message.content;
    
    console.log('GPT response for', source, ':', extractedText);
    
    // Parse the JSON response
    try {
      return JSON.parse(extractedText);
    } catch (parseError) {
      console.error('Failed to parse GPT response as JSON:', parseError);
      console.error('Raw response:', extractedText);
      throw new Error('Failed to parse extracted data as JSON');
    }

  } catch (error) {
    console.error('Error calling OpenAI API:', error);
    throw error;
  }
}

async function extractTextFromDocument(file: File): Promise<string> {
  if (!azureDocumentIntelligenceKey) {
    throw new Error('Azure Document Intelligence API key not configured');
  }

  try {
    // First, upload the document to Azure Document Intelligence
    const analyzeUrl = 'https://arabicenglishhandwritten.cognitiveservices.azure.com/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-02-29-preview';
    
    const formData = new FormData();
    formData.append('file', file);

    const analyzeResponse = await fetch(analyzeUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
      },
      body: formData,
    });

    if (!analyzeResponse.ok) {
      const errorText = await analyzeResponse.text();
      console.error('Azure Document Intelligence analyze error:', errorText);
      throw new Error(`Azure Document Intelligence analyze error: ${analyzeResponse.status}`);
    }

    // Get the operation location from headers
    const operationLocation = analyzeResponse.headers.get('Operation-Location');
    if (!operationLocation) {
      throw new Error('No operation location returned from Azure Document Intelligence');
    }

    console.log('Document analysis started, operation location:', operationLocation);

    // Poll for results
    let attempts = 0;
    const maxAttempts = 30; // Wait up to 30 seconds
    
    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
      
      const resultResponse = await fetch(operationLocation, {
        headers: {
          'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
        },
      });

      if (!resultResponse.ok) {
        const errorText = await resultResponse.text();
        console.error('Azure Document Intelligence result error:', errorText);
        throw new Error(`Azure Document Intelligence result error: ${resultResponse.status}`);
      }

      const result = await resultResponse.json();
      console.log('Analysis status:', result.status);

      if (result.status === 'succeeded') {
        // Extract text content from the result
        let extractedText = '';
        
        if (result.analyzeResult?.content) {
          extractedText = result.analyzeResult.content;
        } else if (result.analyzeResult?.pages) {
          // Fallback: extract text from pages
          for (const page of result.analyzeResult.pages) {
            if (page.lines) {
              for (const line of page.lines) {
                extractedText += line.content + '\n';
              }
            }
          }
        }

        console.log('Successfully extracted text from document, length:', extractedText.length);
        return extractedText;
      } else if (result.status === 'failed') {
        throw new Error('Document analysis failed: ' + (result.error?.message || 'Unknown error'));
      }

      attempts++;
    }

    throw new Error('Document analysis timed out');

  } catch (error) {
    console.error('Error extracting text from document:', error);
    throw error;
  }
}

function mergeExtractedData(cvData: any, linkedinData: any): any {
  // Simple merge function that prefers CV data over LinkedIn data
  // but adds LinkedIn-specific information where CV data is missing
  
  const merged = JSON.parse(JSON.stringify(cvData)); // Deep clone
  
  for (const section in linkedinData) {
    if (!merged[section]) {
      merged[section] = linkedinData[section];
    } else if (typeof merged[section] === 'object' && !Array.isArray(merged[section])) {
      for (const field in linkedinData[section]) {
        if (!merged[section][field] || merged[section][field] === "") {
          merged[section][field] = linkedinData[section][field];
        }
      }
    }
  }
  
  // Special handling for LinkedIn profile URL
  if (linkedinData?.["Public Social/Professional"]?.["LinkedIn profile"]) {
    if (!merged["Public Social/Professional"]) {
      merged["Public Social/Professional"] = {};
    }
    merged["Public Social/Professional"]["LinkedIn profile"] = linkedinData["Public Social/Professional"]["LinkedIn profile"];
  }
  
  return merged;
}