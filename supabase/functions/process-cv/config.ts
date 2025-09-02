// Configuration and Constants Module
// Single Responsibility: Environment variables, constants, and configuration management

export interface ProcessCvConfig {
  openAIApiKey: string;
  azureDocumentIntelligenceKey: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
  azureEndpoint: string;
  maxPollingAttempts: number;
  pollingIntervalMs: number;
  maxTokens: number;
}

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export const ERROR_MESSAGES = {
  OPENAI_KEY_MISSING: 'OpenAI API key not configured',
  AZURE_KEY_MISSING: 'Azure Document Intelligence API key not configured',
  AUTH_HEADER_MISSING: 'Authorization header missing',
  UNAUTHORIZED: 'Unauthorized',
  REQUEST_BODY_EMPTY: 'Request body is empty',
  DOCUMENT_ANALYSIS_TIMEOUT: 'Document analysis timed out',
  JSON_PARSE_ERROR: 'Failed to parse extracted data as JSON',
} as const;

export const AZURE_CONFIG = {
  ENDPOINT: 'https://arabicenglishhandwritten.cognitiveservices.azure.com/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-02-29-preview',
  MAX_POLLING_ATTEMPTS: 30,
  POLLING_INTERVAL_MS: 1000,
} as const;

export const OPENAI_CONFIG = {
  MODEL: 'gpt-4o',
  TEMPERATURE: 0.1,
  MAX_TOKENS: 4000,
} as const;

export function validateEnvironmentVariables(): ProcessCvConfig {
  const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
  const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!openAIApiKey) {
    throw new Error(ERROR_MESSAGES.OPENAI_KEY_MISSING);
  }
  if (!azureDocumentIntelligenceKey) {
    throw new Error(ERROR_MESSAGES.AZURE_KEY_MISSING);
  }
  if (!supabaseUrl) {
    throw new Error('Supabase URL not configured');
  }
  if (!supabaseServiceKey) {
    throw new Error('Supabase service key not configured');
  }

  return {
    openAIApiKey,
    azureDocumentIntelligenceKey,
    supabaseUrl,
    supabaseServiceKey,
    azureEndpoint: AZURE_CONFIG.ENDPOINT,
    maxPollingAttempts: AZURE_CONFIG.MAX_POLLING_ATTEMPTS,
    pollingIntervalMs: AZURE_CONFIG.POLLING_INTERVAL_MS,
    maxTokens: OPENAI_CONFIG.MAX_TOKENS,
  };
}