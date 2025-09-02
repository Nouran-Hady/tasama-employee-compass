import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { validateEnvironmentVariables } from './config.ts';
import { AzureDocumentIntelligence, type FileData } from './azure-document-intelligence.ts';
import { createOperationLogger } from './logger.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

console.log('🟢 Process CV function starting up...');

serve(async (req) => {
  const requestId = crypto.randomUUID();
  const opLogger = createOperationLogger('ProcessCV', 'main', requestId);
  
  opLogger.info('Function invoked', { 
    method: req.method,
    url: req.url,
    requestId
  });

  if (req.method === 'OPTIONS') {
    opLogger.info('Handling CORS preflight request');
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Validate environment variables
    const config = validateEnvironmentVariables();
    opLogger.debug('Environment variables validated');

    // Parse request body
    const body = await req.json();
    opLogger.info('Request received', {
      hasCvFile: !!body.cvFile,
      hasLinkedInUrl: !!body.linkedinUrl
    });

    // Validate required data
    if (!body.cvFile) {
      opLogger.error('Missing CV file in request');
      throw new Error('CV file is required');
    }

    // Extract file data
    const fileData: FileData = {
      name: body.cvFile.name,
      size: body.cvFile.size,
      type: body.cvFile.type,
      data: body.cvFile.data
    };

    opLogger.info('Processing CV document', {
      fileName: fileData.name,
      fileSize: fileData.size,
      fileType: fileData.type
    });

    // Initialize Azure Document Intelligence
    const azureProcessor = new AzureDocumentIntelligence(config);
    
    // Extract text from document
    const extractedText = await azureProcessor.extractTextFromDocument(fileData, requestId);
    
    opLogger.complete('CV processing completed successfully');

    return new Response(JSON.stringify({ 
      success: true,
      extractedText,
      requestId,
      timestamp: new Date().toISOString()
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    opLogger.error('CV processing failed', error);
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      requestId,
      timestamp: new Date().toISOString()
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});