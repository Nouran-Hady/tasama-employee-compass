import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { validateEnvironmentVariables } from './config.ts';
import { AzureDocumentIntelligence, type FileData } from './azure-document-intelligence.ts';
import { OpenAIProcessor } from './openai-processor.ts';
import { DatabaseOperations } from './database-operations.ts';
import { DataUtils } from './data-utils.ts';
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

    // Initialize Supabase client
    const supabase = createClient(config.supabaseUrl, config.supabaseServiceKey);
    
    // Parse request body
    const body = await req.json();
    opLogger.info('Request received', {
      hasCvFile: !!body.cvFile,
      hasLinkedInUrl: !!body.linkedinUrl
    });

    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    const dbOps = new DatabaseOperations(config);
    let userId = 'anonymous';
    
    if (authHeader) {
      try {
        const user = await dbOps.authenticateUser(authHeader);
        userId = user.id;
        opLogger.info('User authenticated', { userId });
      } catch (authError) {
        opLogger.warn('Authentication failed, proceeding as anonymous', authError);
      }
    }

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
      fileType: fileData.type,
      userId
    });

    // Step 1: Extract text from document using Azure Document Intelligence
    const azureProcessor = new AzureDocumentIntelligence(config);
    const extractedText = await azureProcessor.extractTextFromDocument(fileData, userId);
    
    opLogger.info('Text extraction completed', { textLength: extractedText.length });

    // Step 2: Process extracted text with OpenAI to get structured data
    const openAIProcessor = new OpenAIProcessor(config);
    const structuredData = await openAIProcessor.extractDataWithGPT(extractedText, 'CV', userId);
    
    opLogger.info('OpenAI processing completed', { sectionsCount: Object.keys(structuredData).length });

    // Step 3: Process LinkedIn data if provided
    let mergedData = structuredData;
    if (body.linkedinUrl) {
      opLogger.info('Processing LinkedIn URL', { url: body.linkedinUrl });
      
      // For now, just add the LinkedIn URL to the data
      // TODO: Implement actual LinkedIn scraping
      if (mergedData['Public Social/Professional']) {
        mergedData['Public Social/Professional']['LinkedIn profile'] = body.linkedinUrl;
      } else {
        mergedData['Public Social/Professional'] = {
          'LinkedIn profile': body.linkedinUrl,
          'GitHub/Portfolio/Behance': ''
        };
      }
    }

    // Step 4: Validate and sanitize the data
    const validationResult = DataUtils.validateExtractedData(mergedData, userId);
    if (!validationResult.isValid) {
      opLogger.warn('Data validation issues found', { errors: validationResult.errors });
    }

    const sanitizedData = DataUtils.sanitizeDataForStorage(mergedData, userId);

    // Step 5: Store the processed data in database
    let storageResult = null;
    if (userId !== 'anonymous') {
      try {
        storageResult = await dbOps.storeProcessedData(userId, sanitizedData, fileData);
        opLogger.info('Data stored successfully', storageResult);
      } catch (storageError) {
        opLogger.error('Failed to store data', storageError);
        // Continue execution even if storage fails
      }
    }
    
    opLogger.complete('CV processing pipeline completed successfully');

    return new Response(JSON.stringify({ 
      success: true,
      extractedText,
      structuredData: sanitizedData,
      validation: validationResult,
      storage: storageResult,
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