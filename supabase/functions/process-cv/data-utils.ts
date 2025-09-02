// Data Processing Utilities Module
// Single Responsibility: Data transformation, validation, and merging logic

import { createOperationLogger } from './logger.ts';

export interface MergeOptions {
  preferCvData?: boolean;
  preserveLinkedInUrl?: boolean;
}

export class DataUtils {
  static mergeExtractedData(
    cvData: any, 
    linkedinData: any, 
    options: MergeOptions = {},
    userId?: string
  ): any {
    const opLogger = createOperationLogger('DataUtils', 'mergeExtractedData', userId);
    
    const {
      preferCvData = true,
      preserveLinkedInUrl = true
    } = options;

    opLogger.info('Starting data merge', {
      hasCvData: !!cvData && Object.keys(cvData).length > 0,
      hasLinkedInData: !!linkedinData && Object.keys(linkedinData).length > 0,
      preferCvData,
      preserveLinkedInUrl
    });

    // If no data to merge, return what we have
    if (!cvData && !linkedinData) {
      opLogger.warn('No data to merge');
      return {};
    }
    
    if (!linkedinData || Object.keys(linkedinData).length === 0) {
      opLogger.info('Only CV data available, returning CV data');
      return cvData || {};
    }
    
    if (!cvData || Object.keys(cvData).length === 0) {
      opLogger.info('Only LinkedIn data available, returning LinkedIn data');
      return linkedinData;
    }

    try {
      // Deep clone CV data as base
      const merged = JSON.parse(JSON.stringify(cvData));
      
      opLogger.debug('Starting section-by-section merge', {
        cvSections: Object.keys(cvData).length,
        linkedInSections: Object.keys(linkedinData).length
      });

      // Merge each section from LinkedIn data
      for (const section in linkedinData) {
        if (!merged[section]) {
          // Section doesn't exist in CV data, add from LinkedIn
          merged[section] = linkedinData[section];
          opLogger.debug(`Added new section from LinkedIn: ${section}`);
        } else if (typeof merged[section] === 'object' && !Array.isArray(merged[section])) {
          // Section exists and is an object, merge fields
          this.mergeObjectFields(merged[section], linkedinData[section], preferCvData, opLogger, section);
        } else if (preferCvData) {
          // Keep CV data for non-object fields
          opLogger.debug(`Kept CV data for section: ${section}`);
        } else {
          // Use LinkedIn data
          merged[section] = linkedinData[section];
          opLogger.debug(`Used LinkedIn data for section: ${section}`);
        }
      }

      // Special handling for LinkedIn profile URL
      if (preserveLinkedInUrl && linkedinData?.[\"Public Social/Professional\"]?.[\"LinkedIn profile\"]) {
        if (!merged[\\\"Public Social/Professional\\\"]) {
          merged[\\\"Public Social/Professional\\\"] = {};
        }
        merged[\\\"Public Social/Professional\\\"][\\\"LinkedIn profile\\\"] = linkedinData[\\\"Public Social/Professional\\\"][\\\"LinkedIn profile\\\"];
        opLogger.debug('LinkedIn profile URL preserved');
      }

      const mergedSections = Object.keys(merged).length;
      opLogger.info('Data merge completed successfully', {
        originalCvSections: Object.keys(cvData).length,
        originalLinkedInSections: Object.keys(linkedinData).length,
        finalMergedSections: mergedSections
      });

      return merged;

    } catch (error) {
      opLogger.error('Error during data merge', error);
      // Fallback to CV data if merge fails
      opLogger.warn('Falling back to CV data due to merge error');
      return cvData || {};
    }
  }

  private static mergeObjectFields(
    target: any, 
    source: any, 
    preferTarget: boolean, 
    opLogger: any, 
    sectionName: string
  ): void {
    let fieldsAdded = 0;
    let fieldsUpdated = 0;

    for (const field in source) {
      if (!target[field] || target[field] === \"\") {
        // Field is empty in target, use source value
        target[field] = source[field];
        fieldsAdded++;
      } else if (!preferTarget && source[field] && source[field] !== \"\") {
        // Prefer source data and source has value
        target[field] = source[field];
        fieldsUpdated++;
      }
      // Otherwise keep target value (preferTarget = true and target has value)
    }

    opLogger.debug(`Merged fields in section: ${sectionName}`, {
      fieldsAdded,
      fieldsUpdated,
      totalSourceFields: Object.keys(source).length
    });
  }

  static validateExtractedData(data: any, userId?: string): { isValid: boolean; errors: string[] } {
    const opLogger = createOperationLogger('DataUtils', 'validateExtractedData', userId);
    const errors: string[] = [];

    opLogger.debug('Starting data validation');

    if (!data) {
      errors.push('No data provided for validation');
      return { isValid: false, errors };
    }

    if (typeof data !== 'object') {
      errors.push('Data must be an object');
      return { isValid: false, errors };
    }

    // Check for required sections
    const requiredSections = ['Identity & Contact', 'Role & Employment'];
    const missingSections = requiredSections.filter(section => !data[section]);
    
    if (missingSections.length > 0) {
      errors.push(`Missing required sections: ${missingSections.join(', ')}`);
    }

    // Validate Identity & Contact section
    const identity = data['Identity & Contact'];
    if (identity) {
      if (!identity['Full legal name'] || identity['Full legal name'].trim() === '') {
        errors.push('Full legal name is required in Identity & Contact section');
      }
    }

    // Check if any meaningful data exists
    const hasAnyData = this.checkForMeaningfulData(data);
    if (!hasAnyData) {
      errors.push('No meaningful data found in any section');
    }

    const isValid = errors.length === 0;
    
    opLogger.info('Data validation completed', {
      isValid,
      errorCount: errors.length,
      sectionsCount: Object.keys(data).length
    });

    if (errors.length > 0) {
      opLogger.warn('Validation errors found', { errors });
    }

    return { isValid, errors };
  }

  private static checkForMeaningfulData(data: any): boolean {
    for (const section in data) {
      const sectionData = data[section];
      
      if (Array.isArray(sectionData)) {
        if (sectionData.length > 0) return true;
      } else if (typeof sectionData === 'object') {
        for (const field in sectionData) {
          const value = sectionData[field];
          if (value && value !== '' && value !== null) {
            return true;
          }
        }
      } else if (sectionData && sectionData !== '' && sectionData !== null) {
        return true;
      }
    }
    
    return false;
  }

  static sanitizeDataForStorage(data: any, userId?: string): any {
    const opLogger = createOperationLogger('DataUtils', 'sanitizeDataForStorage', userId);
    
    try {
      opLogger.debug('Starting data sanitization');
      
      // Deep clone to avoid modifying original
      const sanitized = JSON.parse(JSON.stringify(data));
      
      // Remove any potentially sensitive fields that shouldn't be stored
      const sensitiveFields = ['password', 'token', 'apiKey', 'secret'];
      this.removeSensitiveFields(sanitized, sensitiveFields);
      
      // Normalize empty values
      this.normalizeEmptyValues(sanitized);
      
      opLogger.info('Data sanitization completed');
      return sanitized;
      
    } catch (error) {
      opLogger.error('Error during data sanitization', error);
      return data; // Return original if sanitization fails
    }
  }

  private static removeSensitiveFields(obj: any, sensitiveFields: string[]): void {
    if (typeof obj !== 'object' || obj === null) return;
    
    for (const key in obj) {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field.toLowerCase()))) {
        delete obj[key];
      } else if (typeof obj[key] === 'object') {
        this.removeSensitiveFields(obj[key], sensitiveFields);
      }
    }
  }

  private static normalizeEmptyValues(obj: any): void {
    if (typeof obj !== 'object' || obj === null) return;
    
    for (const key in obj) {
      if (obj[key] === null || obj[key] === undefined) {
        obj[key] = '';
      } else if (typeof obj[key] === 'object') {
        this.normalizeEmptyValues(obj[key]);
      }
    }
  }
}
