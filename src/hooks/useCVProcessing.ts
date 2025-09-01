import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface ProcessedData {
  personal: {
    fullName?: string;
    email?: string;
    phone?: string;
    dateOfBirth?: string;
    nationality?: string;
    address?: string;
  };
  employment: {
    desiredJobTitle?: string;
    currentJobTitle?: string;
    experience: Array<{
      company: string;
      position: string;
      startDate: string;
      endDate: string;
      responsibilities: string[];
    }>;
  };
  education: Array<{
    degree: string;
    institution: string;
    graduationYear?: string;
    field?: string;
  }>;
  skills: Array<{
    name: string;
    level: number;
    category: string;
  }>;
  summary: string;
}

export const useCVProcessing = () => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const [processedData, setProcessedData] = useState<ProcessedData | null>(null);

  const processCV = async (
    cvFile: File,
    nationalIdFile?: File,
    linkedinUrl?: string,
    linkedinProfileData?: any
  ) => {
    setIsProcessing(true);
    setProcessingStatus('Uploading files...');
    
    try {
      // Create FormData for multipart upload
      const formData = new FormData();
      formData.append('cv', cvFile);
      if (nationalIdFile) {
        formData.append('nationalId', nationalIdFile);
      }
      if (linkedinUrl) {
        formData.append('linkedinUrl', linkedinUrl);
      }
      if (linkedinProfileData) {
        formData.append('linkedinProfileData', JSON.stringify(linkedinProfileData));
      }

      setProcessingStatus('Processing CV with AI...');

      // Call the edge function
      const { data, error } = await supabase.functions.invoke('process-cv', {
        body: formData,
      });

      if (error) {
        console.error('CV processing error:', error);
        throw new Error(error.message || 'Failed to process CV');
      }

      if (!data.success) {
        throw new Error(data.error || 'CV processing failed');
      }

      setProcessedData(data.data);
      setProcessingStatus('Processing complete!');

      toast({
        title: "CV Processed Successfully",
        description: "Your CV has been analyzed and your profile has been created.",
      });

      return data.data;

    } catch (error) {
      console.error('CV processing failed:', error);
      
      toast({
        title: "Processing Failed",
        description: error instanceof Error ? error.message : "Failed to process CV. Please try again.",
        variant: "destructive",
      });
      
      throw error;
    } finally {
      setIsProcessing(false);
    }
  };

  const resetProcessing = () => {
    setIsProcessing(false);
    setProcessingStatus('');
    setProcessedData(null);
  };

  return {
    processCV,
    resetProcessing,
    isProcessing,
    processingStatus,
    processedData,
  };
};