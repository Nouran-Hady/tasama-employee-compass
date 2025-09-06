import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logError, logInfo, logSuccess } from '@/utils/errorLogger';

interface FileMetadata {
  name: string;
  size: number;
  type: string;
  lastModified: number;
}

interface PersistenceState {
  currentStep: number;
  uploadedFiles: {
    cv?: FileMetadata;
    nationalIdFront?: FileMetadata;
    nationalIdBack?: FileMetadata;
  };
  linkedinUrl: string;
  extractedData: any;
  structuredData: any;
  consentData: any;
  lastSaved: string | null;
  backupReason?: string;
  autoSaveSuccess?: boolean;
  filesNeedReupload?: boolean;
}

interface AutoSaveResult {
  success: boolean;
  error?: string;
  data?: any;
}

export const useDataPersistence = () => {
  const [isSaving, setIsSaving] = useState(false);
  const [lastAutoSave, setLastAutoSave] = useState<Date | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Convert Files to serializable format with content
  const serializeFiles = useCallback(async (files: any) => {
    if (!files) return null;
    
    const serialized: any = {};
    
    for (const key of Object.keys(files)) {
      const file = files[key];
      if (file instanceof File) {
        try {
          // Convert file to base64 data URL for persistence
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          
          serialized[key] = {
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified,
            dataUrl // Store the actual file content
          };
        } catch (error) {
          logError('useDataPersistence', error, { context: 'serializeFile', fileName: file.name });
          // Fallback to metadata only
          serialized[key] = {
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified
          };
        }
      } else if (file) {
        serialized[key] = file;
      }
    }
    
    return serialized;
  }, []);

  // Convert serialized data back to File objects
  const deserializeFiles = useCallback((serializedFiles: any) => {
    if (!serializedFiles) return null;
    
    const files: any = {};
    
    Object.keys(serializedFiles).forEach(key => {
      const fileData = serializedFiles[key];
      if (fileData.dataUrl) {
        try {
          // Convert data URL back to File object
          const byteCharacters = atob(fileData.dataUrl.split(',')[1]);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          
          files[key] = new File([byteArray], fileData.name, {
            type: fileData.type,
            lastModified: fileData.lastModified
          });
        } catch (error) {
          logError('useDataPersistence', error, { context: 'deserializeFile', fileName: fileData.name });
          // File content couldn't be restored
          files[key] = null;
        }
      } else {
        // Only metadata available, file needs re-upload
        files[key] = null;
      }
    });
    
    return files;
  }, []);

  // Save data to session storage with enhanced file handling
  const saveToSession = useCallback(async (data: Partial<PersistenceState>) => {
    try {
      const existingData = sessionStorage.getItem('onboarding_progress');
      const currentData = existingData ? JSON.parse(existingData) : {};
      
      // Serialize files if present
      const processedData = { ...data };
      if (processedData.uploadedFiles) {
        logInfo('useDataPersistence', 'Serializing files for session storage');
        processedData.uploadedFiles = await serializeFiles(processedData.uploadedFiles);
        
        // Check if any files have content
        const hasFileContent = Object.values(processedData.uploadedFiles || {}).some(
          (file: any) => file?.dataUrl
        );
        processedData.filesNeedReupload = !hasFileContent;
      }
      
      const updatedData = {
        ...currentData,
        ...processedData,
        lastSaved: new Date().toISOString()
      };
      
      sessionStorage.setItem('onboarding_progress', JSON.stringify(updatedData));
      logInfo('useDataPersistence', 'Progress saved to session storage', {
        step: updatedData.currentStep,
        hasFiles: !!updatedData.uploadedFiles,
        filesNeedReupload: updatedData.filesNeedReupload
      });
      return true;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'saveToSession' });
      return false;
    }
  }, [serializeFiles]);

  // Load data from session storage with file restoration
  const loadFromSession = useCallback((): Partial<PersistenceState> | null => {
    try {
      const data = sessionStorage.getItem('onboarding_progress');
      if (data) {
        const parsed = JSON.parse(data);
        
        // Restore files if available
        if (parsed.uploadedFiles) {
          logInfo('useDataPersistence', 'Restoring files from session storage');
          const restoredFiles = deserializeFiles(parsed.uploadedFiles);
          parsed.uploadedFiles = restoredFiles;
          
          // Check if any files couldn't be restored
          const missingFiles = Object.values(restoredFiles || {}).some(file => file === null);
          parsed.filesNeedReupload = missingFiles;
        }
        
        logInfo('useDataPersistence', 'Progress loaded from session storage', {
          step: parsed.currentStep,
          hasStructuredData: !!parsed.structuredData,
          hasFiles: !!parsed.uploadedFiles,
          filesNeedReupload: parsed.filesNeedReupload
        });
        return parsed;
      }
      return null;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'loadFromSession' });
      return null;
    }
  }, [deserializeFiles]);

  // Auto-save structured data to database immediately after processing
  const autoSaveProcessedData = useCallback(async (structuredData: any, userId: string): Promise<AutoSaveResult> => {
    setIsSaving(true);
    setHasUnsavedChanges(true);
    
    try {
      logInfo('useDataPersistence', 'Auto-saving processed data to database');
      
      const { data, error } = await supabase
        .from('employee_results')
        .upsert(
          {
            user_id: userId,
            structured_data: structuredData,
            processing_status: 'processed', // Different from 'completed' which requires consent
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id' }
        )
        .select();

      if (error) {
        logError('useDataPersistence', error, { context: 'autoSaveProcessedData' });
        
        // Backup to session storage if database fails
        saveToSession({ 
          structuredData, 
          lastSaved: new Date().toISOString(),
          backupReason: 'database_failure'
        });
        
        return { 
          success: false, 
          error: `Auto-save failed: ${error.message}. Data backed up locally.` 
        };
      }

      logSuccess('useDataPersistence', 'Processed data auto-saved successfully');
      setLastAutoSave(new Date());
      setHasUnsavedChanges(false);
      
      // Update session storage with success
      saveToSession({ 
        structuredData, 
        lastSaved: new Date().toISOString(),
        autoSaveSuccess: true
      });

      return { success: true, data };
      
    } catch (error) {
      logError('useDataPersistence', error, { context: 'autoSaveProcessedData' });
      
      // Backup to session storage
      saveToSession({ 
        structuredData, 
        lastSaved: new Date().toISOString(),
        backupReason: 'exception'
      });
      
      return { 
        success: false, 
        error: `Auto-save error: ${error.message}. Data backed up locally.` 
      };
    } finally {
      setIsSaving(false);
    }
  }, [saveToSession]);

  // Complete final submission with consent
  const completeFinalSubmission = useCallback(async (structuredData: any, consentData: any, userId: string): Promise<AutoSaveResult> => {
    setIsSaving(true);
    
    try {
      logInfo('useDataPersistence', 'Completing final submission with consent');
      
      const { data, error } = await supabase
        .from('employee_results')
        .upsert(
          {
            user_id: userId,
            structured_data: structuredData,
            processing_status: 'completed', // Final status with consent
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id' }
        )
        .select();

      if (error) {
        logError('useDataPersistence', error, { context: 'completeFinalSubmission' });
        return { success: false, error: `Final submission failed: ${error.message}` };
      }

      logSuccess('useDataPersistence', 'Final submission completed successfully');
      
      // Clear session storage on successful completion
      sessionStorage.removeItem('onboarding_progress');
      sessionStorage.removeItem('unsavedData');
      
      setHasUnsavedChanges(false);
      setLastAutoSave(new Date());

      return { success: true, data };
      
    } catch (error) {
      logError('useDataPersistence', error, { context: 'completeFinalSubmission' });
      return { success: false, error: `Final submission error: ${error.message}` };
    } finally {
      setIsSaving(false);
    }
  }, []);

  // Clear all saved data
  const clearSavedData = useCallback(() => {
    sessionStorage.removeItem('onboarding_progress');
    sessionStorage.removeItem('unsavedData');
    setHasUnsavedChanges(false);
    setLastAutoSave(null);
    logInfo('useDataPersistence', 'All saved data cleared');
  }, []);

  // Check for recoverable data on mount
  useEffect(() => {
    const unsavedData = sessionStorage.getItem('unsavedData');
    if (unsavedData) {
      setHasUnsavedChanges(true);
      logInfo('useDataPersistence', 'Found unsaved data that can be recovered');
    }
  }, []);

  return {
    isSaving,
    lastAutoSave,
    hasUnsavedChanges,
    saveToSession,
    loadFromSession,
    autoSaveProcessedData,
    completeFinalSubmission,
    clearSavedData,
    serializeFiles,
    deserializeFiles
  };
};