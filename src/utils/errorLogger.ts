export const logError = (context: string, error: any, extraData?: any) => {
  console.error(`❌ Error in ${context}:`, error);
  console.error(`❌ Error details for ${context}:`, {
    name: error?.name,
    message: error?.message,
    stack: error?.stack,
    cause: error?.cause,
    timestamp: new Date().toISOString(),
    ...(extraData && { extraData })
  });
};

export const logInfo = (context: string, message: string, data?: any) => {
  console.log(`ℹ️ ${context}: ${message}`, data ? data : '');
};

export const logSuccess = (context: string, message: string, data?: any) => {
  console.log(`✅ ${context}: ${message}`, data ? data : '');
};

export const logWarning = (context: string, message: string, data?: any) => {
  console.warn(`⚠️ ${context}: ${message}`, data ? data : '');
};