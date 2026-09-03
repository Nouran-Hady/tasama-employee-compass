import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { logError, logInfo, logSuccess } from '@/utils/errorLogger';
import type { EmployeeResult } from '@/types/database';

interface PersistenceState {
  currentStep: number;
  uploadedFiles: any;
  linkedinUrl: string;
  extractedData: any;
  structuredData: any;
  fieldSources?: any;
  consentData: any;
  lastSaved: string | null;
  backupReason?: string;
  autoSaveSuccess?: boolean;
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

  // Save data to session storage (scoped to the signed-in user)
  const saveToSession = useCallback((data: Partial<PersistenceState>, userId?: string) => {
    try {
      const existingData = sessionStorage.getItem('onboarding_progress');
      const currentData = existingData ? JSON.parse(existingData) : {};

      const updatedData = {
        ...currentData,
        ...data,
        ownerId: userId ?? currentData.ownerId ?? null,
        lastSaved: new Date().toISOString()
      };

      sessionStorage.setItem('onboarding_progress', JSON.stringify(updatedData));
      logInfo('useDataPersistence', 'Progress saved to session storage');
      return true;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'saveToSession' });
      return false;
    }
  }, []);

  // Load data from session storage, only if it belongs to the current user
  const loadFromSession = useCallback((userId?: string): Partial<PersistenceState> | null => {
    try {
      const data = sessionStorage.getItem('onboarding_progress');
      if (!data) return null;

      const parsed = JSON.parse(data);

      // Discard progress that belongs to another (or no) account
      if (!parsed.ownerId || (userId && parsed.ownerId !== userId)) {
        sessionStorage.removeItem('onboarding_progress');
        sessionStorage.removeItem('unsavedData');
        return null;
      }

      // Discard stale progress (older than 12 hours)
      if (parsed.lastSaved && Date.now() - new Date(parsed.lastSaved).getTime() > 12 * 60 * 60 * 1000) {
        sessionStorage.removeItem('onboarding_progress');
        sessionStorage.removeItem('unsavedData');
        return null;
      }

      logInfo('useDataPersistence', 'Progress loaded from session storage', {
        step: parsed.currentStep,
        hasStructuredData: !!parsed.structuredData
      });
      return parsed;
    } catch (error) {
      logError('useDataPersistence', error, { context: 'loadFromSession' });
      return null;
    }
  }, []);


  // Auto-save structured data to database immediately after processing
  const autoSaveProcessedData = useCallback(async (structuredData: any, userId: string, fieldSources?: any): Promise<AutoSaveResult> => {
    setIsSaving(true);
    setHasUnsavedChanges(true);
    
    try {
      logInfo('useDataPersistence', 'Auto-saving processed data to database');
      
      const { data, error } = await supabase
        .from('employee_results' as any)
        .upsert(
          {
            user_id: userId,
            structured_data: structuredData,
            ...(fieldSources ? { field_sources: fieldSources } : {}),
            processing_status: 'processed', // Different from 'completed' which requires consent
            updated_at: new Date().toISOString()
          } as Partial<EmployeeResult> & { field_sources?: any },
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
        }, userId);
        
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
      }, userId);

      return { success: true, data };
      
    } catch (error) {
      logError('useDataPersistence', error, { context: 'autoSaveProcessedData' });
      
      // Backup to session storage
      saveToSession({ 
        structuredData, 
        lastSaved: new Date().toISOString(),
        backupReason: 'exception'
      }, userId);
      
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
        .from('employee_results' as any)
        .upsert(
          {
            user_id: userId,
            structured_data: structuredData,
            processing_status: 'completed', // Final status with consent
            updated_at: new Date().toISOString()
          } as Partial<EmployeeResult>,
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