// Logging Utilities Module
// Single Responsibility: Centralized logging with different levels and contexts

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogContext {
  module?: string;
  operation?: string;
  userId?: string;
  requestId?: string;
  duration?: number;
}

class Logger {
  private static instance: Logger;
  
  private constructor() {}
  
  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString();
    const contextStr = context ? ` [${Object.entries(context).map(([k, v]) => `${k}:${v}`).join(', ')}]` : '';
    return `${timestamp} [${level.toUpperCase()}]${contextStr} ${message}`;
  }

  info(message: string, context?: LogContext): void {
    console.log(this.formatMessage('info', message, context));
  }

  warn(message: string, context?: LogContext): void {
    console.warn(this.formatMessage('warn', message, context));
  }

  error(message: string, error?: Error | any, context?: LogContext): void {
    const errorStr = error ? ` | Error: ${error.message || error}` : '';
    console.error(this.formatMessage('error', message + errorStr, context));
    if (error?.stack) {
      console.error('Stack trace:', error.stack);
    }
  }

  debug(message: string, context?: LogContext): void {
    console.log(this.formatMessage('debug', message, context));
  }

  timing(operation: string, duration: number, context?: LogContext): void {
    this.info(`⏱️ ${operation} completed`, { ...context, duration: `${duration}ms` });
  }
}

export const logger = Logger.getInstance();

export function createOperationLogger(module: string, operation: string, userId?: string) {
  const startTime = Date.now();
  const baseContext = { module, operation, userId };
  
  return {
    info: (message: string, additionalContext?: Record<string, any>) => 
      logger.info(message, { ...baseContext, ...additionalContext }),
    
    warn: (message: string, additionalContext?: Record<string, any>) => 
      logger.warn(message, { ...baseContext, ...additionalContext }),
    
    error: (message: string, error?: Error | any, additionalContext?: Record<string, any>) => 
      logger.error(message, error, { ...baseContext, ...additionalContext }),
    
    debug: (message: string, additionalContext?: Record<string, any>) => 
      logger.debug(message, { ...baseContext, ...additionalContext }),
    
    complete: (message?: string) => {
      const duration = Date.now() - startTime;
      logger.timing(operation, duration, baseContext);
      if (message) {
        logger.info(message, baseContext);
      }
    }
  };
}