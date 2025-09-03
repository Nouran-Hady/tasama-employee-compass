import { useState, useCallback } from 'react';
import { logError, logInfo } from '@/utils/errorLogger';

interface RetryOptions {
  maxAttempts?: number;
  delay?: number;
  exponentialBackoff?: boolean;
}

interface RetryState {
  isRetrying: boolean;
  attemptCount: number;
  canRetry: boolean;
}

export const useRetry = () => {
  const [retryState, setRetryState] = useState<RetryState>({
    isRetrying: false,
    attemptCount: 0,
    canRetry: true
  });

  const executeWithRetry = useCallback(async <T>(
    operation: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> => {
    const {
      maxAttempts = 3,
      delay = 1000,
      exponentialBackoff = true
    } = options;

    let lastError: Error;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      setRetryState({
        isRetrying: attempt > 1,
        attemptCount: attempt,
        canRetry: attempt < maxAttempts
      });

      try {
        logInfo('useRetry', `Attempt ${attempt}/${maxAttempts}`, { operation: operation.name });
        const result = await operation();
        
        // Reset state on success
        setRetryState({
          isRetrying: false,
          attemptCount: 0,
          canRetry: true
        });
        
        if (attempt > 1) {
          logInfo('useRetry', `Operation succeeded on attempt ${attempt}`);
        }
        
        return result;
      } catch (error) {
        lastError = error as Error;
        logError('useRetry', error, { 
          attempt, 
          maxAttempts, 
          willRetry: attempt < maxAttempts 
        });

        if (attempt < maxAttempts) {
          const waitTime = exponentialBackoff ? delay * Math.pow(2, attempt - 1) : delay;
          logInfo('useRetry', `Waiting ${waitTime}ms before retry`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }
    }

    // All attempts failed
    setRetryState({
      isRetrying: false,
      attemptCount: maxAttempts,
      canRetry: false
    });

    throw lastError!;
  }, []);

  const resetRetryState = useCallback(() => {
    setRetryState({
      isRetrying: false,
      attemptCount: 0,
      canRetry: true
    });
  }, []);

  return {
    ...retryState,
    executeWithRetry,
    resetRetryState
  };
};