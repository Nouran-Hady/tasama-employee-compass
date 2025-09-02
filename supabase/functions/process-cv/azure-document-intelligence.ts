// Azure Document Intelligence Module
// Single Responsibility: File processing and text extraction from documents

import { ProcessCvConfig, ERROR_MESSAGES } from './config.ts';
import { createOperationLogger } from './logger.ts';

export interface FileData {
  name: string;
  size: number;
  type: string;
  data: string; // base64 encoded
}

export class AzureDocumentIntelligence {
  private config: ProcessCvConfig;
  
  constructor(config: ProcessCvConfig) {
    this.config = config;
  }

  async extractTextFromDocument(fileData: FileData, userId: string): Promise<string> {
    const opLogger = createOperationLogger('AzureDocumentIntelligence', 'extractTextFromDocument', userId);
    
    try {
      opLogger.info('Starting document text extraction', { 
        fileName: fileData.name,
        fileSize: fileData.size,
        fileType: fileData.type 
      });

      // Convert base64 back to File for Azure Document Intelligence
      const file = this.convertBase64ToFile(fileData);
      opLogger.debug('File converted from base64');

      // Upload document for analysis
      const operationLocation = await this.uploadDocumentForAnalysis(file, opLogger);
      opLogger.info('Document uploaded for analysis', { operationLocation });

      // Poll for results
      const extractedText = await this.pollForResults(operationLocation, opLogger);
      
      opLogger.complete(`Text extraction completed successfully. Extracted ${extractedText.length} characters`);
      return extractedText;

    } catch (error) {
      opLogger.error('Failed to extract text from document', error);
      throw error;
    }
  }

  private convertBase64ToFile(fileData: FileData): File {
    const binaryString = atob(fileData.data);
    const bytes = new Uint8Array(binaryString.length);
    
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    return new File([bytes], fileData.name, { type: fileData.type });
  }

  private async uploadDocumentForAnalysis(file: File, opLogger: any): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);

    opLogger.debug('Uploading document to Azure Document Intelligence', { 
      endpoint: this.config.azureEndpoint 
    });

    const analyzeResponse = await fetch(this.config.azureEndpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': this.config.azureDocumentIntelligenceKey,
      },
      body: formData,
    });

    if (!analyzeResponse.ok) {
      const errorText = await analyzeResponse.text();
      opLogger.error('Azure Document Intelligence analyze error', null, { 
        status: analyzeResponse.status,
        errorText 
      });
      throw new Error(`Azure Document Intelligence analyze error: ${analyzeResponse.status}`);
    }

    const operationLocation = analyzeResponse.headers.get('Operation-Location');
    if (!operationLocation) {
      throw new Error('No operation location returned from Azure Document Intelligence');
    }

    return operationLocation;
  }

  private async pollForResults(operationLocation: string, opLogger: any): Promise<string> {
    let attempts = 0;
    
    opLogger.info('Starting polling for analysis results', { 
      maxAttempts: this.config.maxPollingAttempts,
      intervalMs: this.config.pollingIntervalMs 
    });

    while (attempts < this.config.maxPollingAttempts) {
      await new Promise(resolve => setTimeout(resolve, this.config.pollingIntervalMs));
      attempts++;
      
      opLogger.debug(`Polling attempt ${attempts}/${this.config.maxPollingAttempts}`);

      const resultResponse = await fetch(operationLocation, {
        headers: {
          'Ocp-Apim-Subscription-Key': this.config.azureDocumentIntelligenceKey,
        },
      });

      if (!resultResponse.ok) {
        const errorText = await resultResponse.text();
        opLogger.error('Azure Document Intelligence result error', null, { 
          status: resultResponse.status,
          errorText 
        });
        throw new Error(`Azure Document Intelligence result error: ${resultResponse.status}`);
      }

      const result = await resultResponse.json();
      opLogger.debug('Analysis status received', { 
        status: result.status,
        attempt: attempts 
      });

      if (result.status === 'succeeded') {
        return this.extractTextFromResult(result, opLogger);
      } else if (result.status === 'failed') {
        const errorMessage = result.error?.message || 'Unknown error';
        opLogger.error('Document analysis failed', null, { errorMessage });
        throw new Error('Document analysis failed: ' + errorMessage);
      }
    }

    opLogger.error('Document analysis timed out', null, { 
      attempts: this.config.maxPollingAttempts 
    });
    throw new Error(ERROR_MESSAGES.DOCUMENT_ANALYSIS_TIMEOUT);
  }

  private extractTextFromResult(result: any, opLogger: any): string {
    let extractedText = '';
    
    if (result.analyzeResult?.content) {
      extractedText = result.analyzeResult.content;
      opLogger.debug('Text extracted from content field');
    } else if (result.analyzeResult?.pages) {
      // Fallback: extract text from pages
      opLogger.debug('Extracting text from pages', { 
        pageCount: result.analyzeResult.pages.length 
      });
      
      for (const page of result.analyzeResult.pages) {
        if (page.lines) {
          for (const line of page.lines) {
            extractedText += line.content + '\n';
          }
        }
      }
    }

    if (!extractedText) {
      opLogger.warn('No text content found in analysis result');
      throw new Error('No text content found in document analysis result');
    }

    opLogger.info('Text successfully extracted', { 
      textLength: extractedText.length,
      method: result.analyzeResult?.content ? 'content' : 'pages' 
    });

    return extractedText;
  }
}