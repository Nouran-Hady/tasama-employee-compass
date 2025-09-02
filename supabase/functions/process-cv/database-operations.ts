// Database Operations Module
// Single Responsibility: All database interactions and data persistence

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ProcessCvConfig } from './config.ts';
import { createOperationLogger } from './logger.ts';
import { FileData } from './azure-document-intelligence.ts';

export interface DatabaseStorageResult {
  employeeResultId: string;
  cvDocumentStored: boolean;
  profileStored: boolean;
  skillsStored: number;
}

export class DatabaseOperations {
  private supabase: SupabaseClient;
  private config: ProcessCvConfig;
  
  constructor(config: ProcessCvConfig) {
    this.config = config;
    this.supabase = createClient(config.supabaseUrl, config.supabaseServiceKey);
  }

  async storeProcessedData(
    userId: string, 
    extractedData: any, 
    cvFileData?: FileData
  ): Promise<DatabaseStorageResult> {
    const opLogger = createOperationLogger('DatabaseOperations', 'storeProcessedData', userId);
    
    try {
      opLogger.info('Starting data storage process', { 
        hasExtractedData: !!extractedData,
        hasCvFile: !!cvFileData,
        sectionsCount: Object.keys(extractedData || {}).length 
      });

      // Store employee results first (primary data)
      const employeeResultId = await this.storeEmployeeResults(userId, extractedData, opLogger);
      
      // Store CV document record
      const cvDocumentStored = await this.storeCvDocument(userId, cvFileData, extractedData, opLogger);
      
      // Store profile data
      const profileStored = await this.storeProfile(userId, extractedData, opLogger);
      
      // Store skills
      const skillsStored = await this.storeSkills(userId, extractedData, opLogger);

      const result: DatabaseStorageResult = {
        employeeResultId,
        cvDocumentStored,
        profileStored,
        skillsStored
      };

      opLogger.complete('Data storage completed successfully');
      opLogger.info('Storage summary', result);
      
      return result;

    } catch (error) {
      opLogger.error('Failed to store processed data', error);
      throw error;
    }
  }

  private async storeEmployeeResults(userId: string, extractedData: any, opLogger: any): Promise<string> {
    opLogger.debug('Storing employee results');
    
    const { data: employeeResult, error: resultError } = await this.supabase
      .from('employee_results')
      .insert({
        user_id: userId,
        structured_data: extractedData,
        processing_status: 'completed',
      })
      .select()
      .single();

    if (resultError) {
      opLogger.error('Database error storing employee results', resultError);
      throw resultError;
    }

    opLogger.info('Employee results stored successfully', { 
      resultId: employeeResult.id 
    });

    return employeeResult.id;
  }

  private async storeCvDocument(
    userId: string, 
    cvFileData: FileData | undefined, 
    extractedData: any, 
    opLogger: any
  ): Promise<boolean> {
    if (!cvFileData) {
      opLogger.debug('No CV file data to store');
      return false;
    }

    opLogger.debug('Storing CV document record', { 
      fileName: cvFileData.name,
      fileSize: cvFileData.size 
    });
    
    const { error: cvError } = await this.supabase
      .from('cv_documents')
      .insert({
        user_id: userId,
        filename: cvFileData.name,
        file_size: cvFileData.size,
        file_type: cvFileData.type,
        file_url: 'processed',
        extracted_data: extractedData,
        processing_status: 'completed',
      });

    if (cvError) {
      opLogger.error('Database error storing CV document', cvError);
      return false;
    }

    opLogger.info('CV document record stored successfully');
    return true;
  }

  private async storeProfile(userId: string, extractedData: any, opLogger: any): Promise<boolean> {
    const identityData = extractedData['Identity & Contact'] || {};
    const employmentData = extractedData['Role & Employment'] || {};
    
    opLogger.debug('Storing profile data', { 
      hasIdentityData: Object.keys(identityData).length > 0,
      hasEmploymentData: Object.keys(employmentData).length > 0 
    });
    
    const profileData = {
      user_id: userId,
      full_name: identityData['Full legal name'] || '',
      email: identityData['Email']?.['Work'] || identityData['Email']?.['Personal'] || '',
      phone: identityData['Phone'] || '',
      nationality: identityData['Nationality'] || '',
      date_of_birth: this.formatDate(identityData['Date of birth']),
      job_title: employmentData['Current job title'] || '',
      department: employmentData['Department'] || '',
      employment_type: employmentData['Employment type'] || '',
      start_date: this.formatDate(employmentData['Start date']),
    };

    const { error: profileError } = await this.supabase
      .from('profiles')
      .upsert(profileData);

    if (profileError) {
      opLogger.error('Database error storing profile', profileError);
      return false;
    }

    opLogger.info('Profile data stored successfully', { 
      fieldsStored: Object.keys(profileData).filter(key => profileData[key]).length 
    });

    return true;
  }

  private async storeSkills(userId: string, extractedData: any, opLogger: any): Promise<number> {
    const skillsData = extractedData['Skills & Tools']?.['Technical skills'] || [];
    
    if (!Array.isArray(skillsData) || skillsData.length === 0) {
      opLogger.debug('No technical skills to store');
      return 0;
    }

    opLogger.debug('Storing technical skills', { skillsCount: skillsData.length });
    
    let storedCount = 0;
    
    for (const skill of skillsData) {
      if (skill.Skill) {
        try {
          await this.supabase
            .from('skills')
            .insert({
              user_id: userId,
              skill_name: skill.Skill || '',
              skill_level: skill['Proficiency (1-5)'] ? parseInt(skill['Proficiency (1-5)']) || 1 : 1,
              source: 'CV',
              data_source: 'CV'
            });
          
          storedCount++;
        } catch (skillError) {
          opLogger.warn('Failed to store individual skill', skillError, { 
            skillName: skill.Skill 
          });
        }
      }
    }

    opLogger.info('Skills stored successfully', { 
      totalSkills: skillsData.length,
      storedCount 
    });

    return storedCount;
  }

  private formatDate(dateString: string): string | null {
    if (!dateString) return null;
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return null;
      return date.toISOString().split('T')[0];
    } catch {
      return null;
    }
  }

  async authenticateUser(authHeader: string): Promise<{ id: string; email?: string }> {
    const opLogger = createOperationLogger('DatabaseOperations', 'authenticateUser');
    
    if (!authHeader) {
      opLogger.error('Authorization header missing');
      throw new Error('Authorization header missing');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await this.supabase.auth.getUser(token);
    
    if (userError || !user) {
      opLogger.error('Authentication failed', userError);
      throw new Error('Unauthorized');
    }

    opLogger.info('User authenticated successfully', { userId: user.id });
    
    return {
      id: user.id,
      email: user.email
    };
  }
}