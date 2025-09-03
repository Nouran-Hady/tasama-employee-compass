import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

console.log("Process-CV function starting...");

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// File validation constants
const ALLOWED_FILE_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function validateFile(cvFileData: any): string | null {
  if (!cvFileData?.data || !cvFileData?.type || !cvFileData?.size) {
    return 'Missing file data, type, or size';
  }
  
  if (!ALLOWED_FILE_TYPES.includes(cvFileData.type)) {
    return `Unsupported file type: ${cvFileData.type}. Allowed types: PDF, DOCX, PNG, JPG`;
  }
  
  if (cvFileData.size > MAX_FILE_SIZE) {
    return `File too large: ${Math.round(cvFileData.size / 1024 / 1024)}MB. Maximum allowed: 10MB`;
  }
  
  return null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = generateRequestId();
  const timestamp = new Date().toISOString();
  console.log(`Process-CV function invoked - Request ID: ${requestId}`);

  try {
    if (!azureDocumentIntelligenceKey) throw new Error('Azure Document Intelligence API key not configured');

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Parse body safely
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid JSON payload',
        requestId,
        timestamp,
        message: 'Failed to parse request body'
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Request ${requestId} - Body keys:`, Object.keys(body));

    const cvFileData = body.cvFile;
    let extractedText = '';
    let structuredData = null;

    // --- CV PROCESSING (Azure + OpenAI) ---
    if (cvFileData?.data) {
      try {
        // Validate file
        const validationError = validateFile(cvFileData);
        if (validationError) {
          throw new Error(validationError);
        }

        console.log(`Request ${requestId} - Processing CV: ${cvFileData.name} (${Math.round(cvFileData.size / 1024)}KB)`);

        // Convert Base64 → binary
        const binaryString = atob(cvFileData.data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);

        extractedText = await extractTextFromDocument(bytes, cvFileData.type, cvFileData.name, requestId);
        console.log(`Request ${requestId} - Extracted text length:`, extractedText.length);

        if (!extractedText.trim()) {
          console.warn(`Request ${requestId} - No text extracted from document`);
        }

        // Process with OpenAI GPT-4 for structured data extraction
        if (extractedText.trim()) {
          try {
            console.log(`Request ${requestId} - Processing with OpenAI GPT-4...`);
            structuredData = await extractStructuredData(extractedText, requestId);
            console.log(`Request ${requestId} - Structured data extraction completed`);
          } catch (openaiError) {
            console.error(`Request ${requestId} - OpenAI processing failed:`, openaiError);
            // Continue without structured data - we still have raw text
          }
        }
      } catch (error) {
        console.error(`Request ${requestId} - Error processing CV file:`, error);
        throw new Error(`Failed to process CV: ${error.message}`);
      }
    } else {
      throw new Error('No CV file provided');
    }

    console.log(`Request ${requestId} - Processing completed successfully`);

    return new Response(JSON.stringify({ 
      success: true, 
      data: {
        extractedText: extractedText,
        structuredData: structuredData,
        fileName: cvFileData?.name,
        fileSize: cvFileData?.size,
        processedAt: timestamp
      },
      extractedText,
      structuredData,
      requestId,
      timestamp,
      message: 'Document processed successfully'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error(`Request ${requestId} - Process-CV error:`, error);
    console.error(`Request ${requestId} - Error details:`, {
      name: error.name,
      message: error.message, 
      stack: error.stack,
      cause: error.cause
    });
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      requestId,
      timestamp,
      message: 'Failed to process document',
      details: {
        errorName: error.name,
        stack: error.stack?.split('\n').slice(0, 5) // First 5 lines of stack
      }
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function extractTextFromDocument(fileBytes: Uint8Array, contentType: string, fileName: string, requestId: string): Promise<string> {
  if (!azureDocumentIntelligenceKey) {
    throw new Error('Azure Document Intelligence API key not configured');
  }

  try {
    const analyzeUrl = 'https://arabicenglishhandwritten.cognitiveservices.azure.com/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-02-29-preview';
    console.log(`Request ${requestId} - Sending ${fileBytes.length} bytes to Azure for: ${fileName}`);

    const analyzeResponse = await fetch(analyzeUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
        'Content-Type': contentType || 'application/octet-stream'
      },
      body: fileBytes,
    });

    if (!analyzeResponse.ok) {
      const errorText = await analyzeResponse.text();
      console.error(`Request ${requestId} - Azure analyze error:`, errorText);
      throw new Error(`Azure analyze error (${analyzeResponse.status}): ${errorText}`);
    }

    const operationLocation = analyzeResponse.headers.get('Operation-Location');
    if (!operationLocation) {
      throw new Error('Missing Operation-Location header from Azure');
    }

    console.log(`Request ${requestId} - Polling Azure for results...`);

    // Poll for result
    let attempts = 0;
    const maxAttempts = 30;
    while (attempts++ < maxAttempts) {
      await new Promise(r => setTimeout(r, 1000));
      
      const resultResponse = await fetch(operationLocation, {
        headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey },
      });

      if (!resultResponse.ok) {
        console.error(`Request ${requestId} - Error polling result:`, resultResponse.status);
        continue;
      }

      const result = await resultResponse.json();
      console.log(`Request ${requestId} - Azure status: ${result.status} (attempt ${attempts})`);
      
      if (result.status === 'succeeded') {
        const content = result.analyzeResult?.content || '';
        console.log(`Request ${requestId} - Azure extraction successful, content length: ${content.length}`);
        return content;
      }
      
      if (result.status === 'failed') {
        const error = result.error || 'Unknown error';
        console.error(`Request ${requestId} - Azure analysis failed:`, error);
        throw new Error(`Document analysis failed: ${JSON.stringify(error)}`);
      }
    }

    throw new Error(`Document analysis timed out after ${maxAttempts} seconds`);
  } catch (error) {
    console.error(`Request ${requestId} - Error extracting text from document:`, error);
    throw error;
  }
}

async function extractStructuredData(extractedText: string, requestId: string): Promise<any> {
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

Now, here is the document content: ${extractedText}`;

  try {
    console.log(`Request ${requestId} - Sending text to OpenAI GPT-4...`);
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4.1-2025-04-14',
        messages: [
          { role: 'user', content: prompt }
        ],
        max_tokens: 4000,
        temperature: 0.1
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Request ${requestId} - OpenAI API error:`, errorText);
      throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const gptResponse = data.choices[0].message.content;
    
    console.log(`Request ${requestId} - GPT-4 response length:`, gptResponse.length);

    // Parse the JSON response
    try {
      const structuredData = JSON.parse(gptResponse);
      console.log(`Request ${requestId} - Successfully parsed structured data`);
      return structuredData;
    } catch (parseError) {
      console.error(`Request ${requestId} - Failed to parse GPT-4 response as JSON:`, parseError);
      throw new Error('Failed to parse structured data from GPT-4 response');
    }

  } catch (error) {
    console.error(`Request ${requestId} - Error in structured data extraction:`, error);
    throw error;
  }
}
