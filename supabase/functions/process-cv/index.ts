import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

console.log("Process-CV function starting...");

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  console.log('Process-CV function invoked');

  try {
    if (!openAIApiKey) throw new Error('OpenAI API key not configured');
    if (!azureDocumentIntelligenceKey) throw new Error('Azure Document Intelligence API key not configured');

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Authorization header missing');

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) throw new Error('Unauthorized');

    // Parse body safely
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ success: false, error: 'Invalid JSON payload' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log('Request body keys:', Object.keys(body));

    const cvFileData = body.cvFile;
    const linkedinUrl = body.linkedinUrl;
    let extractedData: Record<string, any> = {};

    // --- CV PROCESSING ---
    if (cvFileData?.data) {
      try {
        console.log(`Processing CV: ${cvFileData.name}`);

        // Convert Base64 → binary
        const binaryString = atob(cvFileData.data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);

        const extractedText = await extractTextFromDocument(bytes, cvFileData.type, cvFileData.name);
        console.log('Extracted text length:', extractedText.length);

        const cvData = await extractDataWithGPT(extractedText, 'CV');
        extractedData = { ...extractedData, ...cvData };
      } catch (error) {
        console.error('Error processing CV file:', error);
        throw new Error(`Failed to process CV: ${error.message}`);
      }
    }

    // --- LINKEDIN PROCESSING ---
    if (linkedinUrl) {
      try {
        const linkedinData = await extractDataWithGPT(`LinkedIn Profile URL: ${linkedinUrl}`, 'LinkedIn');
        extractedData = mergeExtractedData(extractedData, linkedinData);
      } catch (error) {
        console.error('Error processing LinkedIn URL:', error);
      }
    }

    // Store results in database (unchanged logic here)...

    return new Response(JSON.stringify({ success: true, data: extractedData }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Process-CV error:', error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// --- extractDataWithGPT & mergeExtractedData remain the same ---

async function extractTextFromDocument(fileBytes: Uint8Array, contentType: string, fileName: string): Promise<string> {
  if (!azureDocumentIntelligenceKey) {
    throw new Error('Azure Document Intelligence API key not configured');
  }

  try {
    const analyzeUrl = 'https://arabicenglishhandwritten.cognitiveservices.azure.com/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-02-29-preview';
    console.log(`Sending ${fileBytes.length} bytes to Azure for: ${fileName}`);

    const analyzeResponse = await fetch(analyzeUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey,
        'Content-Type': contentType || 'application/octet-stream'
        // Removed Content-Length!
      },
      body: fileBytes,
    });

    if (!analyzeResponse.ok) {
      const errorText = await analyzeResponse.text();
      throw new Error(`Azure analyze error (${analyzeResponse.status}): ${errorText}`);
    }

    const operationLocation = analyzeResponse.headers.get('Operation-Location');
    if (!operationLocation) throw new Error('Missing Operation-Location header from Azure');

    // Poll for result
    let attempts = 0;
    const maxAttempts = 30;
    while (attempts++ < maxAttempts) {
      await new Promise(r => setTimeout(r, 1000));
      const resultResponse = await fetch(operationLocation, {
        headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey },
      });

      const result = await resultResponse.json();
      if (result.status === 'succeeded') {
        return result.analyzeResult?.content || '';
      }
      if (result.status === 'failed') {
        throw new Error('Document analysis failed');
      }
    }

    throw new Error('Document analysis timed out after 30s');
  } catch (error) {
    console.error('Error extracting text from document:', error);
    throw error;
  }
}
