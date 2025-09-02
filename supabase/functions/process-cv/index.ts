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
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = crypto.randomUUID();
  const timestamp = new Date().toISOString();

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Get user from request
    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      throw new Error('Unauthorized');
    }

    const formData = await req.formData();
    const cvFile = formData.get('cvFile') as File;

    console.log(`[${requestId}] Processing request for user:`, user.id);
    console.log(`[${requestId}] CV file:`, cvFile ? cvFile.name : 'none');

    if (!cvFile) {
      return new Response(JSON.stringify({
        success: false,
        message: "No CV file provided",
        error: "CVFile is required"
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate file type (.pdf, .docx, .png, .jpg only)
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/png',
      'image/jpeg',
      'image/jpg'
    ];
    
    if (!allowedTypes.includes(cvFile.type)) {
      console.error(`[${requestId}] Invalid file type:`, cvFile.type);
      return new Response(JSON.stringify({
        success: false,
        message: "Invalid file type. Only PDF, DOCX, PNG, and JPG files are allowed.",
        error: `File type ${cvFile.type} is not supported`
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate file size (10MB max)
    if (cvFile.size > 10 * 1024 * 1024) {
      console.error(`[${requestId}] File too large:`, cvFile.size);
      return new Response(JSON.stringify({
        success: false,
        message: "File size must be less than 10MB.",
        error: `File size ${cvFile.size} exceeds 10MB limit`
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[${requestId}] Processing CV file...`);
    
    // Extract text from CV using Azure Document Intelligence
    const extractedText = await extractTextFromDocument(cvFile, requestId);
    
    console.log(`[${requestId}] Successfully extracted text, length:`, extractedText.length);

    return new Response(JSON.stringify({
      success: true,
      message: "Text extracted successfully.",
      extractedText: extractedText,
      requestId: requestId,
      timestamp: timestamp
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });


  } catch (error) {
    console.error(`[${requestId}] Error in process-cv function:`, error);
    return new Response(JSON.stringify({
      success: false,
      message: "Failed to extract text.",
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

async function extractTextFromDocument(file: File, requestId: string): Promise<string> {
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

    console.log(`[${requestId}] Document analysis started, operation location:`, operationLocation);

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
      console.log(`[${requestId}] Analysis status:`, result.status);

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

        console.log(`[${requestId}] Successfully extracted text from document, length:`, extractedText.length);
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