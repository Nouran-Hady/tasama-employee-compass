import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logError, logInfo, logSuccess } from '@/utils/errorLogger';

interface PersistenceState {
  currentStep: number;
  uploadedFiles: any;
  linkedinUrl: string;
  extractedData: any;
  structuredData: any;
  consentData: any;
  lastSaved: string | null;
  backupReason?: string;
  autoSaveSuccess?: boolean;
  hasFileReferences?: boolean;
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

  // Save data to session storage with file serialization
  const saveToSession = useCallback((data: Partial<PersistenceState>) => {
    try {
      const existingData = sessionStorage.getItem('onboarding_progress');
      const currentData = existingData ? JSON.parse(existingData) : {};
      
      // Handle file serialization for uploadedFiles
      const processedData = { ...data };
      if (data.uploadedFiles) {
        processedData.uploadedFiles = Object.entries(data.uploadedFiles).reduce((acc, [key, file]) => {
          if (file && file instanceof File) {
            // Store file metadata only, files will need to be re-uploaded
            acc[key] = {
              name: file.name,
              type: file.type,
              size: file.size,
              lastModified: file.lastModified,
              isFileReference: true
            };
          } else {
            acc[key] = file;
          }
          return acc;
        }, {});
      }
      
      const updatedData = {
        ...currentData,
        ...processedData,
        lastSaved: new Date().toISOString()
      };
      
      sessionStorage.setItem('onboarding_progress', JSON.stringify(updatedData));
      logInfo('useDataPersistence', 'Progress saved to session storage', {
        hasUploadedFiles: !!data.uploadedFiles,
        currentStep: data.currentStep
      });
      return true;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'saveToSession' });
      return false;
    }
  }, []);

  // Load data from session storage
  const loadFromSession = useCallback((): Partial<PersistenceState> | null => {
    try {
      const data = sessionStorage.getItem('onboarding_progress');
      if (data) {
        const parsed = JSON.parse(data);
        
        // Check if uploaded files need attention (they can't be fully restored)
        let hasFileReferences = false;
        if (parsed.uploadedFiles) {
          hasFileReferences = Object.values(parsed.uploadedFiles).some(
            (file: any) => file && file.isFileReference
          );
        }
        
        logInfo('useDataPersistence', 'Progress loaded from session storage', {
          step: parsed.currentStep,
          hasStructuredData: !!parsed.structuredData,
          hasFileReferences
        });
        
        return { ...parsed, hasFileReferences };
      }
      return null;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'loadFromSession' });
      return null;
    }
  }, []);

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
    clearSavedData
  };
};