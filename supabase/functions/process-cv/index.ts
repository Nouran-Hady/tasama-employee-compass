import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { decodeEgyptianNationalId, extractIdExpiry, findDigitRuns, parseEgyptianIdBack } from './egyptian-id-ocr.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface FileData {
  data: string; // base64 encoded
  name: string;
  type: string;
  size: number;
}

interface RequestBody {
  cvFile?: FileData;
  nationalIdFront?: FileData;
  nationalIdBack?: FileData;
  linkedinUrl?: string;
  linkedinData?: any;
}

// Configuration
const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
// No silent fallback: the endpoint must be configured explicitly so we never hit the wrong resource.
const azureDocumentIntelligenceEndpoint = (Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT') || '').replace(/\/+$/, '');
const azureHost = (() => { try { return new URL(azureDocumentIntelligenceEndpoint).host; } catch { return '(invalid or missing endpoint)'; } })();
const openaiApiKey = Deno.env.get('OPENAI_API_KEY');
const rayaOcrApiKey = Deno.env.get('RAYA_OCR_API_KEY');
const scrapingDogApiKey = Deno.env.get('SCRAPINGDOG_API_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Validation
const allowedContentTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
const maxFileSize = 10 * 1024 * 1024; // 10MB

function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function validateFile(file: FileData): string | null {
  if (!file || !file.data) return 'File data is missing';
  if (!allowedContentTypes.includes(file.type)) return `Unsupported file type: ${file.type}`;
  if (file.size > maxFileSize) return `File too large: ${Math.round(file.size / 1024 / 1024)}MB`;
  return null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = generateRequestId();
  console.log(`Process-CV function invoked - Request ID: ${requestId}`);

  try {
    console.log(`${requestId} - [Azure DI] endpoint host: ${azureHost}`);
    if (!azureDocumentIntelligenceKey || !azureDocumentIntelligenceEndpoint) {
      console.error(`${requestId} - [Azure DI] Missing AZURE_DOCUMENT_INTELLIGENCE_KEY or AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT`);
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Service configuration error',
        requestId
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Authentication is mandatory
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Authentication required',
        requestId
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    
    if (authError || !user) {
      console.error(`${requestId} - Authentication failed:`, authError?.message);
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid or expired token',
        requestId
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const userId = user.id;
    let username: string | null = null;
    
    // Fetch username from profiles table, falling back to the sign-up metadata
    const { data: profile } = await supabase
      .from('profiles')
      .select('username')
      .eq('user_id', user.id)
      .maybeSingle();
    
    username = profile?.username
      || user.user_metadata?.username
      || user.user_metadata?.full_name
      || (user.email ? user.email.split('@')[0] : null);

    // Backfill the profile row if it is missing so the username is stable going forward
    if (!profile && username) {
      await supabase
        .from('profiles')
        .upsert({ user_id: user.id, username, full_name: username }, { onConflict: 'user_id' });
    }
    console.log(`${requestId} - User authenticated: ${userId}, username: ${username}`);

    // Parse body safely
    let body: RequestBody;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid JSON payload',
        requestId
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Request ${requestId} - Processing:`, {
      hasCv: !!body.cvFile,
      hasNationalIdFront: !!body.nationalIdFront,
      hasNationalIdBack: !!body.nationalIdBack,
      hasLinkedinUrl: !!body.linkedinUrl,
      hasLinkedinData: !!body.linkedinData
    });

    // Validate that at least some data is provided
    if (!body.cvFile && (!body.nationalIdFront || !body.nationalIdBack)) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Either CV or both National ID front and back must be provided',
        requestId
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    let extractedText = '';
    let nationalIdData: any = {};
    let linkedInProfile: any = null;

    // Process LinkedIn URL if provided (scrape profile data)
    if (body.linkedinUrl && scrapingDogApiKey) {
      // Validate LinkedIn URL format
      const linkedinUrlRegex = /^https?:\/\/(www\.)?linkedin\.com\/in\/[\w\-]{3,100}\/?$/;
      if (typeof body.linkedinUrl !== 'string' || body.linkedinUrl.length > 200) {
        console.log(`${requestId} - Invalid LinkedIn URL format, skipping`);
      } else if (!linkedinUrlRegex.test(body.linkedinUrl.trim().toLowerCase())) {
        console.log(`${requestId} - LinkedIn URL doesn't match expected pattern, skipping`);
      } else {
        console.log(`Request ${requestId} - Processing LinkedIn URL`);
        
        try {
          linkedInProfile = await scrapeLinkedInProfile(body.linkedinUrl, scrapingDogApiKey, requestId);
          console.log(`Request ${requestId} - LinkedIn profile scraped successfully`);
        } catch (error) {
          console.error(`Request ${requestId} - LinkedIn scraping error:`, error.message);
          // Don't throw error for LinkedIn scraping failure, just log and continue
          console.log(`Request ${requestId} - Continuing without LinkedIn data`);
        }
      }
    }

    // Process CV if provided
    if (body.cvFile) {
      console.log(`Request ${requestId} - Processing CV:`, body.cvFile.name);
      
      const validationError = validateFile(body.cvFile);
      if (validationError) {
        throw new Error(`CV validation failed: ${validationError}`);
      }

      try {
        const cvBytes = Uint8Array.from(atob(body.cvFile.data), c => c.charCodeAt(0));
        extractedText = await extractTextFromDocument(cvBytes, body.cvFile.type, body.cvFile.name, requestId);
        console.log(`Request ${requestId} - CV text extracted, length:`, extractedText.length);
      } catch (error) {
        console.error(`Request ${requestId} - CV processing error:`, error);
        throw new Error(`Failed to process CV: ${error.message}`);
      }
    }

    // Process National ID Front if provided
    if (body.nationalIdFront) {
      console.log(`Request ${requestId} - Processing National ID Front:`, body.nationalIdFront.name);
      
      const validationError = validateFile(body.nationalIdFront);
      if (validationError) {
        throw new Error(`National ID Front validation failed: ${validationError}`);
      }

      try {
        const frontBytes = Uint8Array.from(atob(body.nationalIdFront.data), c => c.charCodeAt(0));
        nationalIdData.front = await extractEgyptianIdData(frontBytes, body.nationalIdFront.type, 'front', requestId);
        console.log(`Request ${requestId} - National ID Front processed successfully`);
      } catch (error) {
        console.error(`Request ${requestId} - National ID Front processing error:`, error);
        console.log(`Request ${requestId} - Continuing without National ID Front data`);
        nationalIdData.front = { success: false, error: error.message };
      }
    }

    // Process National ID Back if provided
    if (body.nationalIdBack) {
      console.log(`Request ${requestId} - Processing National ID Back:`, body.nationalIdBack.name);
      
      const validationError = validateFile(body.nationalIdBack);
      if (validationError) {
        throw new Error(`National ID Back validation failed: ${validationError}`);
      }

      try {
        const backBytes = Uint8Array.from(atob(body.nationalIdBack.data), c => c.charCodeAt(0));
        nationalIdData.back = await extractEgyptianIdData(backBytes, body.nationalIdBack.type, 'back', requestId);
        console.log(`Request ${requestId} - National ID Back processed successfully`);
      } catch (error) {
        console.error(`Request ${requestId} - National ID Back processing error:`, error);
        console.log(`Request ${requestId} - Continuing without National ID Back data`);
        nationalIdData.back = { success: false, error: error.message };
      }
    }

    // Deterministically decode the 14-digit national ID number (birth date, gender, governorate)
    const idText = [
      nationalIdData.front?.content,
      nationalIdData.front?.fields?.DocumentNumber,
      nationalIdData.back?.content,
    ].filter(Boolean).join('\n');
    let decodedId = decodeEgyptianNationalId(idText);
    const idExpiry = extractIdExpiry(nationalIdData.back?.content || '');
    console.log(`Request ${requestId} - ID digit runs considered:`, findDigitRuns(idText));
    console.log(`Request ${requestId} - Decoded National ID:`, decodedId, 'expiry:', idExpiry);
    if (decodedId) {
      nationalIdData.decoded = { ...decodedId, expiry: idExpiry };
    }

    // Validate that we have some data to process
    const hasIdData = nationalIdData.front || nationalIdData.back;
    if (!extractedText.trim() && !hasIdData) {
      return new Response(JSON.stringify({
        success: false,
        error: 'No data could be extracted from the provided documents',
        requestId
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Extract structured data using OpenAI
    let rawStructuredData;
    try {
      console.log(`Request ${requestId} - Starting OpenAI processing`);
      // Use scraped LinkedIn profile if available, otherwise use provided LinkedIn data
      const linkedinDataToUse = linkedInProfile || body.linkedinData;
      rawStructuredData = await extractStructuredData(extractedText, nationalIdData, requestId, openaiApiKey, body.linkedinUrl, linkedinDataToUse);
      console.log(`Request ${requestId} - Structured data extracted successfully`);
    } catch (error) {
      console.error(`Request ${requestId} - OpenAI processing error:`, error);
      throw new Error(`Failed to extract structured data: ${error.message}`);
    }

    // Transform OpenAI response to match UI structure
    const transformStructuredData = (openAIData: any) => {
      // OpenAI is already returning data in the correct structure, so we just need to pass it through
      // with minimal transformation to ensure all expected fields exist
      return {
        "Identity & Contact": {
          ...openAIData["Identity & Contact"],
          "username": username || "", // Add username from auth system
          "linkedin_username": openAIData["Identity & Contact"]?.["linkedin_username"] || "",
          "national_id_name": openAIData["Identity & Contact"]?.["national_id_name"] || "",
          "cv_name": openAIData["Identity & Contact"]?.["cv_name"] || "",
          "Full legal name": openAIData["Identity & Contact"]?.["Full legal name"] || "",
          "Preferred name": openAIData["Identity & Contact"]?.["Preferred name"] || "",
          "Date of birth": openAIData["Identity & Contact"]?.["Date of birth"] || "",
          "Age": openAIData["Identity & Contact"]?.["Age"] || "",
          "Nationality": openAIData["Identity & Contact"]?.["Nationality"] || "",
          "National ID number & issuer": openAIData["Identity & Contact"]?.["National ID number & issuer"] || "",
          "Passport number & expiry": openAIData["Identity & Contact"]?.["Passport number & expiry"] || "",
          "Email": {
            "Personal": openAIData["Identity & Contact"]?.["Email"]?.["Personal"] || "",
            "Work": openAIData["Identity & Contact"]?.["Email"]?.["Work"] || ""
          },
          "Phone": openAIData["Identity & Contact"]?.["Phone"] || "",
          "Address": {
            "City": openAIData["Identity & Contact"]?.["Address"]?.["City"] || "",
            "Governorate/State": openAIData["Identity & Contact"]?.["Address"]?.["Governorate/State"] || "",
            "Country": openAIData["Identity & Contact"]?.["Address"]?.["Country"] || "",
            "Postal Code": openAIData["Identity & Contact"]?.["Address"]?.["Postal Code"] || ""
          }
        },
        "Role & Employment": {
          ...openAIData["Role & Employment"],
          "Current job title": openAIData["Role & Employment"]?.["Current job title"] || "",
          "Department": openAIData["Role & Employment"]?.["Department"] || "",
          "Manager": openAIData["Role & Employment"]?.["Manager"] || "",
          "Employment type": openAIData["Role & Employment"]?.["Employment type"] || "",
          "Start date": openAIData["Role & Employment"]?.["Start date"] || "",
          "Probation end date": openAIData["Role & Employment"]?.["Probation end date"] || "",
          "Work location": openAIData["Role & Employment"]?.["Work location"] || "",
          "Shift": openAIData["Role & Employment"]?.["Shift"] || "",
          "Work eligibility / visa status": openAIData["Role & Employment"]?.["Work eligibility / visa status"] || ""
        },
        "Career History": openAIData["Career History"] || [],
        "Manager/Supervisor References": openAIData["Manager/Supervisor References"] || [],
        "Education & Credentials": {
          "Degrees": openAIData["Education & Credentials"]?.["Degrees"] || [],
          "Certifications": openAIData["Education & Credentials"]?.["Certifications"] || [],
          "Licenses/Regulatory Registrations": openAIData["Education & Credentials"]?.["Licenses/Regulatory Registrations"] || []
        },
        "Skills & Tools": {
          "Technical skills": openAIData["Skills & Tools"]?.["Technical skills"] || [],
          "Business/Soft skills": openAIData["Skills & Tools"]?.["Business/Soft skills"] || [],
          "Tools used": openAIData["Skills & Tools"]?.["Tools used"] || []
        },
        "Compliance & Security": openAIData["Compliance & Security"] || {},
        "Availability & Work Patterns": openAIData["Availability & Work Patterns"] || {},
        "Health & Safety": openAIData["Health & Safety"] || {},
        "Emergency & Payroll-lite": openAIData["Emergency & Payroll-lite"] || {},
        "Public Social/Professional": openAIData["Public Social/Professional"] || {},
        "Personal": openAIData["Personal"] || {}
      };
    };

    console.log(`Request ${requestId} - Transforming data structure for UI compatibility`);
    const structuredData = transformStructuredData(rawStructuredData);

    // Safety net: if OCR text decoding failed but the AI still surfaced a 14-digit ID number, decode that.
    if (!decodedId) {
      const aiIdField = String(structuredData["Identity & Contact"]?.["National ID number & issuer"] || '');
      const fallback = decodeEgyptianNationalId(aiIdField);
      if (fallback) {
        decodedId = fallback;
        console.log(`Request ${requestId} - Decoded National ID from AI-extracted number (fallback)`, fallback);
      }
    }

    // Hard-override identity fields with deterministic values decoded from the 14-digit ID number.
    // The AI must never be trusted for these when the ID card was read successfully.
    if (decodedId) {
      const identity = structuredData["Identity & Contact"];
      identity["National ID number & issuer"] = `${decodedId.nationalId} (Egyptian National ID)`;
      identity["Date of birth"] = decodedId.dateOfBirth;
      identity["Age"] = String(decodedId.age);
      identity["Nationality"] = "Egyptian";
      identity["Gender"] = decodedId.gender;
      identity["Address"]["Country"] = "Egypt";
      if (!identity["Address"]["Governorate/State"] || identity["Address"]["Governorate/State"] === "Not Provided") {
        identity["Address"]["Governorate/State"] = decodedId.governorate;
      }
      if (idExpiry) identity["National ID expiry"] = idExpiry;
    }

    // Marital status / religion are printed (in Arabic) on the back of the Egyptian ID only.
    const backInfo = parseEgyptianIdBack(nationalIdData.back?.content || '');
    console.log(`Request ${requestId} - Parsed ID back info:`, backInfo);
    if (backInfo.maritalStatus) {
      structuredData["Personal"] = structuredData["Personal"] || {};
      structuredData["Personal"]["Marital status"] = backInfo.maritalStatus;
    }
    if (backInfo.religion) {
      structuredData["Personal"] = structuredData["Personal"] || {};
      structuredData["Personal"]["Religion"] = backInfo.religion;
    }

    if (decodedId) {
      const identity = structuredData["Identity & Contact"];
      // The card's printed serial (e.g. "HV5141298") is not a phone number; drop it if the AI used it.
      if (identity["Phone"] && !/^\+?\d{10,15}$/.test(String(identity["Phone"]).replace(/[\s-]/g, ''))) {
        identity["Phone"] = "Not Provided";
      }
      console.log(`Request ${requestId} - Applied decoded National ID overrides`, decodedId);
    }

    // Return success response
    return new Response(JSON.stringify({
      success: true,
      requestId,
      extractedText,
      nationalIdData,
      structuredData
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error(`Request ${requestId} - Function error:`, error.message, error.stack);
    return new Response(JSON.stringify({
      success: false,
      error: 'Document processing failed. Please try again or contact support.',
      requestId
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});

// Azure Document Intelligence text extraction
async function extractTextFromDocument(
  fileBytes: Uint8Array, 
  contentType: string, 
  filename: string, 
  requestId: string
): Promise<string> {
  console.log(`${requestId} - [Azure DI] CV analyze started (model=prebuilt-read, host=${azureHost}, file=${filename})`);

  const analyzeUrl = `${azureDocumentIntelligenceEndpoint}/formrecognizer/documentModels/prebuilt-read:analyze?api-version=2023-07-31`;

  try {
    const analyzeResponse = await fetch(analyzeUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
        'Content-Type': contentType,
      },
      body: fileBytes,
    });

    console.log(`${requestId} - [Azure DI] CV analyze HTTP ${analyzeResponse.status} apim-request-id=${analyzeResponse.headers.get('apim-request-id') || 'n/a'}`);
    if (!analyzeResponse.ok) {
      const errorText = await analyzeResponse.text();
      throw new Error(`Azure API analysis request failed: ${analyzeResponse.status} - ${errorText}`);
    }

    const operationLocation = analyzeResponse.headers.get('Operation-Location');
    if (!operationLocation) {
      throw new Error('No operation location returned from Azure API');
    }

    console.log(`${requestId} - [Azure DI] CV analysis accepted, polling for results...`);

    // Poll for results
    let attempt = 0;
    const maxAttempts = 30;
    const pollInterval = 2000;

    while (attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, pollInterval));
      
      const resultResponse = await fetch(operationLocation, {
        headers: {
          'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
        },
      });

      if (!resultResponse.ok) {
        throw new Error(`Azure API result request failed: ${resultResponse.status}`);
      }

      const result = await resultResponse.json();
      
      if (result.status === 'succeeded') {
        console.log(`${requestId} - [Azure DI] CV analyze completed (chars=${result.analyzeResult?.content?.length || 0})`);
        
        if (!result.analyzeResult?.content) {
          console.warn(`${requestId} - No text content found in document`);
          return '';
        }
        
        return result.analyzeResult.content;
      } else if (result.status === 'failed') {
        throw new Error(`Document analysis failed: ${JSON.stringify(result.error)}`);
      }
      
      attempt++;
      console.log(`${requestId} - [Azure DI] CV analysis in progress, attempt ${attempt}/${maxAttempts}`);
    }

    throw new Error('Document analysis timed out');
    
  } catch (error) {
    console.error(`${requestId} - [Azure DI] CV analyze error:`, error);
    throw error;
  }
}

// National ID OCR processing using Azure Document Intelligence (prebuilt-idDocument)
async function extractEgyptianIdData(
  imageBytes: Uint8Array,
  contentType: string,
  side: 'front' | 'back',
  requestId: string
): Promise<any> {
  console.log(`${requestId} - [Azure DI] ID ${side} analyze started (${imageBytes?.length || 0} bytes, ${contentType}, host=${azureHost})`);

  if (!imageBytes || imageBytes.length === 0) {
    throw new Error('No image data provided.');
  }

  // Front uses the prebuilt-idDocument model for structured fields.
  // Back typically has no structured model — use prebuilt-read for raw text.
  const model = side === 'front' ? 'prebuilt-idDocument' : 'prebuilt-read';
  const analyzeUrl = `${azureDocumentIntelligenceEndpoint}/formrecognizer/documentModels/${model}:analyze?api-version=2023-07-31`;

  const analyzeResponse = await fetch(analyzeUrl, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey!,
      'Content-Type': contentType,
    },
    body: imageBytes,
  });

  console.log(`${requestId} - [Azure DI] ID ${side} analyze HTTP ${analyzeResponse.status} model=${model} apim-request-id=${analyzeResponse.headers.get('apim-request-id') || 'n/a'}`);
  if (!analyzeResponse.ok) {
    const errorText = await analyzeResponse.text();
    console.error(`${requestId} - [Azure DI] ID ${side} analyze failed:`, analyzeResponse.status, errorText);
    throw new Error(`Azure ID OCR request failed: ${analyzeResponse.status} - ${errorText}`);
  }

  const operationLocation = analyzeResponse.headers.get('Operation-Location');
  if (!operationLocation) {
    throw new Error('No operation location returned from Azure ID OCR');
  }

  const maxAttempts = 30;
  const pollInterval = 2000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, pollInterval));
    const resultResponse = await fetch(operationLocation, {
      headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey! },
    });
    if (!resultResponse.ok) {
      throw new Error(`Azure ID OCR poll failed: ${resultResponse.status}`);
    }
    const result = await resultResponse.json();
    if (result.status === 'succeeded') {
      console.log(`${requestId} - [Azure DI] ID ${side} analyze completed (model=${model})`);
      const doc = result.analyzeResult?.documents?.[0];
      const fields: Record<string, any> = {};
      if (doc?.fields) {
        for (const [k, v] of Object.entries<any>(doc.fields)) {
          fields[k] = v?.valueString ?? v?.content ?? v?.valueDate ?? v?.valueCountryRegion ?? null;
        }
      }
      return {
        fields,
        content: result.analyzeResult?.content || '',
      };
    }
    if (result.status === 'failed') {
      throw new Error(`Azure ID OCR failed: ${JSON.stringify(result.error)}`);
    }
  }
  throw new Error('Azure ID OCR timed out');
}

// OpenAI structured data extraction
async function extractStructuredData(
  cvText: string, 
  nationalIdData: any, 
  requestId: string, 
  openaiKey: string, 
  linkedinUrl?: string,
  linkedinData?: any
): Promise<any> {
  console.log(`${requestId} - Starting structured data extraction with OpenAI`);
  console.log(`${requestId} - Has CV text:`, !!cvText);
  console.log(`${requestId} - Has National ID data:`, !!(nationalIdData.front || nationalIdData.back));
  console.log(`${requestId} - LinkedIn URL provided:`, !!linkedinUrl);
  console.log(`${requestId} - LinkedIn data provided:`, !!linkedinData);

  const systemPrompt = `You are an expert data extraction specialist. Extract and structure employee information from the provided CV text, Egyptian National ID data, and LinkedIn profile data into a comprehensive JSON format.

CRITICAL INSTRUCTIONS:

1.	PRIORITIZE National ID data for identity fields (name, national ID, birth date, etc.).

2.	Extract SEPARATE name fields from different sources:
    - linkedin_username: Extract the username/profile name from LinkedIn data
    - national_id_name: Extract the full legal name from National ID data  
    - cv_name: Extract the name variations found in CV text

3.	Avoid Data Duplications

4.	Use CV data to supplement professional information.

5.	If National ID conflicts with CV data, prefer National ID for identity fields.

6.	Extract ALL information found, including fields explicitly marked as "Not Provided".

7.	Use the EXACT field names and structure specified below.

8.	If a field is missing or marked "Not Provided", return "Not Provided" (string) instead of null or empty string.

9.	For arrays, always return an array—even if empty ([]).

10.	Maintain data accuracy – do not infer or assume missing information.

11.	Parse dates into YYYY-MM-DD format when possible.

12.	Calculate Age from Date of Birth if available, otherwise extract directly from text.

13.	Extract GPA/CGPA information from education section and include it with the corresponding degree.

11.	Extract phone numbers, emails, and addresses exactly as written.

12.	Preserve the term "Not Provided" exactly when it appears in the source.

EGYPTIAN NATIONAL ID DATA PRIORITY:

1.	Use National ID data for: name, national ID number, birth date, nationality.

2.	Cross-reference with CV data for validation.

3.	If National ID provides address, use it as primary address.

REQUIRED JSON STRUCTURE:
(Keep the same structure as before, but every field must either have an extracted value or "Not Provided" if missing.)

-------------------------
OUTPUT JSON STRUCTURE:
-------------------------

{
  "Identity & Contact": {
    "linkedin_username": "",
    "national_id_name": "",
    "cv_name": "",
    "Full legal name": "",
    "Preferred name": "",
    "Date of birth": "",
    "Age": "",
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
        "Graduation Year": "",
        "GPA": ""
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
}`;

  const userPrompt = `Please extract structured data from the following sources:

${linkedinUrl ? `LinkedIn Profile URL: ${linkedinUrl}\n\n` : ''}

${linkedinData ? `LINKEDIN PROFILE DATA (OAuth Connected):
${JSON.stringify(linkedinData, null, 2)}

` : ''}

${nationalIdData.decoded ? `VERIFIED NATIONAL ID FACTS (decoded from the 14-digit ID number — these are AUTHORITATIVE, use them exactly and do NOT override with any other value):
- National ID number: ${nationalIdData.decoded.nationalId}
- Date of birth: ${nationalIdData.decoded.dateOfBirth}
- Age: ${nationalIdData.decoded.age}
- Gender: ${nationalIdData.decoded.gender}
- Governorate: ${nationalIdData.decoded.governorate}
- Country: Egypt
${nationalIdData.decoded.expiry ? `- Card expiry: ${nationalIdData.decoded.expiry}` : ''}
NOTE: A short alphanumeric code on the front (e.g. "HV5141298") is the card's print serial, NOT the national ID and NOT a phone number. Never use it for any field.
The Arabic text lines on the front are: full name (may span two lines), then the street address, then "area - governorate". Put the street/area in City and the governorate in Governorate/State.

` : ''}
${nationalIdData.front ? `EGYPTIAN NATIONAL ID - FRONT SIDE DATA:
${JSON.stringify(nationalIdData.front, null, 2)}

` : ''}

${nationalIdData.back ? `EGYPTIAN NATIONAL ID - BACK SIDE DATA:
${JSON.stringify(nationalIdData.back, null, 2)}

` : ''}

${cvText ? `CV/RESUME TEXT:
${cvText}` : ''}

EXTRACTION PRIORITY AND DEDUPLICATION RULES:
1. Use National ID data for identity fields (name, ID number, birth date, nationality, address)
2. Use CV data for professional information (experience, education, skills, detailed job descriptions)  
3. Use LinkedIn data for professional networking information and current position verification
4. CRITICAL: Remove duplicate work experiences by comparing company names, job titles, and date ranges
5. When merging duplicate experiences from different sources:
   - Keep the most detailed job description and responsibilities (usually from CV)
   - Use LinkedIn for current/recent position verification and professional summary
   - Use exact date ranges from the most reliable source
   - Combine unique achievements and responsibilities from all sources
6. If conflicts exist, prioritize: National ID > CV > LinkedIn for personal info, CV > LinkedIn > National ID for professional details
7. Do NOT create separate entries for the same job position - merge them into one comprehensive entry

DEDUPLICATION EXAMPLES:
- If CV shows "Software Developer at Raya Integration (2024-present)" AND LinkedIn shows "Software Developer at Raya Integration" → Create ONE entry with combined information
- If both sources mention similar skills → Combine into single skill entry without duplication

Return ONLY the JSON object with the exact structure specified above.`;

  try {
    const lovableKey = Deno.env.get('LOVABLE_API_KEY');
    if (!lovableKey) throw new Error('LOVABLE_API_KEY not configured');
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${lovableKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' },
      }),
    });
    if (!response.ok) {
      const errorData = await response.text();
      console.error(`${requestId} - Lovable AI error:`, response.status, errorData);
      throw new Error(`AI Gateway request failed: ${response.status} - ${errorData}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
console.log(content)
    if (!content) {
      throw new Error('No content returned from AI Gateway');
    }

    console.log(`${requestId} - OpenAI response received, parsing JSON...`);

    try {
      const structuredData = JSON.parse(content);
      console.log(`${requestId} - Successfully parsed structured data`);
      return structuredData;
    } catch (parseError) {
      console.error(`${requestId} - JSON parsing error:`, parseError);
      console.error(`${requestId} - Raw content:`, content);
      throw new Error(`Failed to parse OpenAI response as JSON: ${parseError.message}`);
    }

  } catch (error) {
    console.error(`${requestId} - OpenAI processing error:`, error);
    throw error;
  }
}

// LinkedIn profile scraping using ScrapingDog API
async function scrapeLinkedInProfile(
  linkedinUrl: string, 
  scrapingDogApiKey: string, 
  requestId: string
): Promise<any> {
  console.log(`${requestId} - Starting LinkedIn profile scraping for:`, linkedinUrl);

  // Extract profile ID from LinkedIn URL
  const profileMatch = linkedinUrl.match(/\/in\/([^\/\?]+)/);
  if (!profileMatch) {
    throw new Error('Invalid LinkedIn URL format');
  }
  
  const profileId = profileMatch[1];
  console.log(`${requestId} - LinkedIn profile ID:`, profileId);

  try {
    const scrapingUrl = `https://api.scrapingdog.com/linkedin?api_key=${scrapingDogApiKey}&type=profile&linkId=${profileId}&premium=true`;
    
    console.log(`${requestId} - Calling ScrapingDog API...`);
    
    const response = await fetch(scrapingUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`ScrapingDog API error: ${response.status} - ${errorText}`);
    }

    const profileData = await response.json();
    console.log(`${requestId} - LinkedIn profile scraped successfully:`, Object.keys(profileData));

    return profileData;
    
  } catch (error) {
    console.error(`${requestId} - LinkedIn scraping error:`, error);
    throw error;
  }
}