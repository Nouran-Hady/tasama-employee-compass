// Main Process CV Handler - Orchestrates the entire CV processing workflow
// Single Responsibility: Request orchestration, authentication, and response handling

import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// Import all modules
import { validateEnvironmentVariables, CORS_HEADERS } from './config.ts';
import { logger, createOperationLogger } from './logger.ts';
import { AzureDocumentIntelligence, FileData } from './azure-document-intelligence.ts';
import { OpenAIProcessor } from './openai-processor.ts';
import { DatabaseOperations } from './database-operations.ts';
import { DataUtils } from './data-utils.ts';

serve(async (req) => {
  const requestId = crypto.randomUUID();
  const mainLogger = createOperationLogger('MainHandler', 'process-cv-request', undefined);
  
  mainLogger.info('🚀 Process CV function called', { 
    requestId,
    method: req.method,
    userAgent: req.headers.get('user-agent')
  });

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    mainLogger.info('✅ Handling CORS preflight request', { requestId });
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    // Validate environment configuration
    mainLogger.info('🔐 Validating environment variables', { requestId });
    const config = validateEnvironmentVariables();
    mainLogger.info('✅ Environment variables validated', { requestId });

    // Initialize services
    const dbOps = new DatabaseOperations(config);
    const azureProcessor = new AzureDocumentIntelligence(config);
    const openaiProcessor = new OpenAIProcessor(config);

    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    const user = await dbOps.authenticateUser(authHeader!);
    mainLogger.info('✅ User authenticated', { 
      requestId,
      userId: user.id 
    });

    // Parse request body
    mainLogger.info('📥 Parsing request body', { requestId });
    const body = await req.json();
    
    const requestSummary = {
      hasCvFile: !!body.cvFile,
      cvFileName: body.cvFile?.name,
      cvFileSize: body.cvFile?.size,
      hasLinkedInUrl: !!body.linkedinUrl,
      linkedinUrl: body.linkedinUrl
    };
    
    mainLogger.info('📋 Request data parsed', { 
      requestId,
      userId: user.id,
      ...requestSummary 
    });

    const cvFileData: FileData | undefined = body.cvFile;
    const linkedinUrl: string | undefined = body.linkedinUrl;

    let extractedData = {};

    // Process CV file if provided
    if (cvFileData && cvFileData.data) {
      mainLogger.info('📄 Processing CV file', { 
        requestId,
        userId: user.id,
        fileName: cvFileData.name 
      });
      
      try {
        // Extract text from CV using Azure Document Intelligence
        const extractedText = await azureProcessor.extractTextFromDocument(cvFileData, user.id);
        
        // Extract structured data using OpenAI
        const cvData = await openaiProcessor.extractDataWithGPT(extractedText, 'CV', user.id);
        extractedData = { ...extractedData, ...cvData };
        
        mainLogger.info('✅ CV processing completed', { 
          requestId,
          userId: user.id,
          textLength: extractedText.length 
        });
        
      } catch (error) {
        mainLogger.error('❌ CV processing failed', error, { 
          requestId,
          userId: user.id,
          fileName: cvFileData.name 
        });
        throw new Error(`Failed to process CV: ${error.message}`);
      }
    }

    // Process LinkedIn URL if provided
    if (linkedinUrl) {
      mainLogger.info('🔗 Processing LinkedIn URL', { 
        requestId,
        userId: user.id,
        linkedinUrl 
      });
      
      try {
        // Extract data from LinkedIn URL using OpenAI
        const linkedinData = await openaiProcessor.extractDataWithGPT(
          `LinkedIn Profile URL: ${linkedinUrl}`, 
          'LinkedIn', 
          user.id
        );
        
        // Merge LinkedIn data with CV data
        extractedData = DataUtils.mergeExtractedData(extractedData, linkedinData, {}, user.id);
        
        mainLogger.info('✅ LinkedIn processing completed', { 
          requestId,
          userId: user.id 
        });
        
      } catch (error) {
        mainLogger.error('❌ LinkedIn processing failed', error, { 
          requestId,
          userId: user.id,
          linkedinUrl 
        });
        // Don't throw here, continue with CV data only
        mainLogger.warn('Continuing with CV data only due to LinkedIn processing error', { 
          requestId,
          userId: user.id 
        });
      }
    }

    // Validate extracted data
    const validation = DataUtils.validateExtractedData(extractedData, user.id);
    if (!validation.isValid) {
      mainLogger.warn('Data validation warnings', { 
        requestId,
        userId: user.id,
        errors: validation.errors 
      });
    }

    // Sanitize and store data if we have any
    if (extractedData && Object.keys(extractedData).length > 0) {
      mainLogger.info('💾 Storing processed data', { 
        requestId,
        userId: user.id,
        sectionsCount: Object.keys(extractedData).length 
      });
      
      // Sanitize data before storage
      const sanitizedData = DataUtils.sanitizeDataForStorage(extractedData, user.id);
      
      // Store in database
      const storageResult = await dbOps.storeProcessedData(user.id, sanitizedData, cvFileData);
      
      mainLogger.info('✅ Data storage completed', { 
        requestId,
        userId: user.id,
        ...storageResult 
      });
    } else {
      mainLogger.warn('No data to store', { 
        requestId,
        userId: user.id 
      });
    }

    mainLogger.complete('🎉 CV processing completed successfully');

    return new Response(JSON.stringify({ 
      success: true, 
      data: extractedData,
      requestId,
      validation: validation.isValid ? undefined : validation.errors
    }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    mainLogger.error('❌ Process CV function failed', error, { requestId });
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      requestId
    }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});