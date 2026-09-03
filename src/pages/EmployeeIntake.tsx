import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useDataPersistence } from "@/hooks/useDataPersistence";
import { useRetry } from "@/hooks/useRetry";
import { useLinkedInAuth } from "@/hooks/useLinkedInAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  Upload, 
  FileText, 
  IdCard, 
  Linkedin, 
  CheckCircle, 
  Clock, 
  AlertCircle,
  User,
  Building,
  GraduationCap,
  Briefcase,
  X,
  ArrowRight
} from "lucide-react";
import { StructuredDataDisplay } from "@/components/StructuredDataDisplay";
// VoiceAssistant replaced by global ChatAssistant

const EmployeeIntake = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { 
    isSaving, 
    lastAutoSave, 
    hasUnsavedChanges,
    saveToSession,
    loadFromSession,
    autoSaveProcessedData,
    completeFinalSubmission,
    clearSavedData
  } = useDataPersistence();
  const { isRetrying, attemptCount, executeWithRetry } = useRetry();
  const { 
    isConnecting, 
    isConnected, 
    linkedInProfile, 
    connectLinkedIn, 
    disconnectLinkedIn 
  } = useLinkedInAuth();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [uploadedFiles, setUploadedFiles] = useState({
    cv: null,
    nationalIdFront: null,
    nationalIdBack: null
  });
  const [isProcessing, setIsProcessing] = useState(false);
  // 'collect' = reading documents into the data pool, 'resolve' = filling profile fields from the pool
  const [processingStage, setProcessingStage] = useState<'idle' | 'collect' | 'resolve' | 'done'>('idle');
  const [extractedData, setExtractedData] = useState(null);
  const [structuredData, setStructuredData] = useState(null);
  const [fieldSources, setFieldSources] = useState<any>(null);
  const [poolSources, setPoolSources] = useState<Array<{ source_type: string; file_name: string | null; captured_at: string }>>([]);
  const [consentData, setConsentData] = useState({
    termsAccepted: false,
    privacyAccepted: false,
    dataProcessingAccepted: false
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dataRecovered, setDataRecovered] = useState(false);
  const [linkedInUrl, setLinkedInUrl] = useState('');
  // True when documents were added/removed after the last processing run
  const [documentsChanged, setDocumentsChanged] = useState(false);

  // Any change to the uploaded documents makes previously processed results stale
  const invalidatePreviousRun = () => {
    setDocumentsChanged(true);
    if (structuredData || extractedData) {
      console.log('🧹 Documents changed — discarding previous processing results');
      setStructuredData(null);
      setFieldSources(null);
      setExtractedData(null);
      setProcessingStage('idle');
      setConsentData({
        termsAccepted: false,
        privacyAccepted: false,
        dataProcessingAccepted: false
      });
      clearSavedData();
    }
  };

  // Full reset so the user can update their data from scratch.
  // Only the sources you re-upload are replaced in your data pool; the rest are kept.
  const resetIntake = () => {
    clearSavedData();
    setUploadedFiles({ cv: null, nationalIdFront: null, nationalIdBack: null });
    setLinkedInUrl('');
    setExtractedData(null);
    setStructuredData(null);
    setFieldSources(null);
    setProcessingStage('idle');
    setConsentData({
      termsAccepted: false,
      privacyAccepted: false,
      dataProcessingAccepted: false
    });
    setDocumentsChanged(false);
    setCurrentStep(1);
    toast({
      title: "Ready to update",
      description: "Upload only what changed — other saved sources stay in your data pool.",
    });
  };

  const handleSaveStructuredData = async (editedData) => {
    setStructuredData(editedData);
    
    // Save to session storage immediately
    saveToSession({ structuredData: editedData }, user?.id);
    
    // Auto-save to database if user is authenticated
    if (user?.id) {
      const result = await autoSaveProcessedData(editedData, user.id, fieldSources);
      if (result.success) {
        toast({
          title: "Changes Saved",
          description: "Your information has been updated and auto-saved successfully.",
        });
      } else {
        toast({
          title: "Changes Saved Locally",
          description: result.error || "Changes saved locally. Will sync when connection is restored.",
          variant: "default",
        });
      }
    } else {
      toast({
        title: "Changes Saved",
        description: "Your information has been updated locally.",
      });
    }
  };

  const handleConsentChange = (field: string, value: boolean) => {
    setConsentData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const submitFinalData = async () => {
    console.log('🚀 submitFinalData function called');
    
    setIsSubmitting(true);
    
    try {
      // Validate consent and data availability
      if (!consentData?.termsAccepted || 
          !consentData?.privacyAccepted || 
          !consentData?.dataProcessingAccepted) {
        console.error('Consent not fully accepted.');
        throw new Error('Please accept all consent items to continue.');
      }

      if (!structuredData) {
        console.error('No structured data found.');
        throw new Error('No employee data found. Please go back and process your documents first.');
      }

      if (!user?.id) {
        console.error('User not authenticated.');
        throw new Error('Please log in to continue.');
      }

      console.log('✅ User authenticated:', user.id);

      // Use the enhanced submission with retry logic
      const result = await executeWithRetry(
        () => completeFinalSubmission(structuredData, consentData, user.id),
        { maxAttempts: 3, delay: 1000, exponentialBackoff: true }
      );

      if (!result.success) {
        throw new Error(result.error);
      }

      console.log('✅ Data successfully saved:', result.data);
      
      toast({
        title: "Onboarding Complete!",
        description: "Your employee information has been saved successfully.",
        variant: "default",
      });

      // Navigate to results page
      navigate('/results');

    } catch (error) {
      console.error('❌ Error in submitFinalData:', error);
      
      let errorMessage = 'An unexpected error occurred.';
      let actionButton = null;

      if (error.message.includes('Please accept all consent')) {
        errorMessage = error.message;
      } else if (error.message.includes('No employee data found')) {
        errorMessage = error.message;
      } else if (error.message.includes('Please log in to continue')) {
        errorMessage = error.message;
        actionButton = 'Login';
      } else {
        errorMessage = `Error: ${error.message}`;
        actionButton = 'Retry';
      }

      toast({
        title: "Submission Failed",
        description: errorMessage,
        variant: "destructive",
        action: actionButton ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (actionButton === "Retry") {
                submitFinalData();
              } else if (actionButton === "Login") {
                navigate('/auth');
              }
            }}
          >
            {actionButton}
          </Button>
        ) : undefined,
      });
    } finally {
      console.log('🏁 Setting isSubmitting to false');
      setIsSubmitting(false);
    }
  };
   
  const cvInputRef = useRef<HTMLInputElement>(null);
  const nationalIdFrontInputRef = useRef<HTMLInputElement>(null);
  const nationalIdBackInputRef = useRef<HTMLInputElement>(null);

  // Authentication and data recovery effect. Local progress is only trusted
  // when the current user still has a matching processed result in the backend.
  useEffect(() => {
    if (authLoading) return;
    
    if (!user) {
      navigate('/auth');
      return;
    }

    // LinkedIn OAuth is now handled automatically via auth state changes in useLinkedInAuth
    // No manual callback handling needed

    if (dataRecovered) return;

    let cancelled = false;

    const recoverProgress = async () => {
      const savedData = loadFromSession(user.id);

      const hasNewUploads = !!(uploadedFiles.cv || uploadedFiles.nationalIdFront || uploadedFiles.nationalIdBack);

      if (savedData?.structuredData && !hasNewUploads) {
        const { data: persistedResult, error } = await supabase
          .from('employee_results')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!cancelled && !error && persistedResult) {
          console.log('🔄 Recovering verified previous session data');

          if (savedData.linkedinUrl) setLinkedInUrl(savedData.linkedinUrl);
          if (savedData.extractedData) setExtractedData(savedData.extractedData);
          setStructuredData(savedData.structuredData);
          if (savedData.fieldSources) setFieldSources(savedData.fieldSources);
          if (savedData.consentData) setConsentData(savedData.consentData);
          if (savedData.currentStep && savedData.currentStep >= 4) {
            setCurrentStep(savedData.currentStep);
            toast({
              title: "Session Recovered",
              description: "Your previous progress has been restored. Upload new documents in step 1 to update your data.",
              variant: "default",
            });
          }
        } else if (!cancelled) {
          // The backend is authoritative. Never display orphaned local PII after
          // records or accounts have been removed.
          clearSavedData();
          setCurrentStep(1);
          setLinkedInUrl('');
          setExtractedData(null);
          setStructuredData(null);
          setConsentData({
            termsAccepted: false,
            privacyAccepted: false,
            dataProcessingAccepted: false
          });
        }
      } else if (!cancelled && savedData) {
        // File objects cannot be restored, so an unprocessed draft is not useful.
        clearSavedData();
      }

      if (!cancelled) setDataRecovered(true);
    };

    recoverProgress();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, navigate, loadFromSession, clearSavedData, dataRecovered, toast]);

  // Auto-save progress whenever important state changes
  useEffect(() => {
    if (dataRecovered && user) {
      saveToSession({
        currentStep,
        linkedinUrl: linkedInUrl,
        extractedData,
        structuredData,
        fieldSources,
        consentData
      }, user.id);
    }
  }, [currentStep, linkedInUrl, extractedData, structuredData, fieldSources, consentData, saveToSession, dataRecovered, user]);

  // Re-fill the profile from the sources already stored in the data pool (no OCR / scraping re-run)
  const refillFromPool = async () => {
    setIsProcessing(true);
    setProcessingStage('resolve');
    try {
      const { data: result, error } = await supabase.functions.invoke('process-cv', {
        body: { mode: 'resolve_only', linkedinUrl: linkedInUrl || null },
      });
      if (error) throw new Error(error.message);
      if (!result?.success || !result.structuredData) throw new Error(result?.error || 'No profile could be built from your saved sources');
      setStructuredData(result.structuredData);
      setFieldSources(result.fieldSources || null);
      setPoolSources(result.sources || []);
      if (result.extractedText) setExtractedData(result.extractedText);
      if (user?.id) await autoSaveProcessedData(result.structuredData, user.id, result.fieldSources);
      setProcessingStage('done');
      toast({ title: 'Profile re-filled', description: `Rebuilt from ${result.sources?.length || 0} saved source(s).` });
    } catch (e: any) {
      setProcessingStage('idle');
      toast({ title: 'Could not re-fill', description: e.message, variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };


  // Auto-trigger processing when user reaches Step 3
  useEffect(() => {
    console.log('📊 Step 3 processing check:', {
      currentStep,
      isProcessing,
      hasStructuredData: !!structuredData,
      hasUploadedFiles: !!(uploadedFiles.cv || uploadedFiles.nationalIdFront || uploadedFiles.nationalIdBack)
    });
    
    const hasFiles = uploadedFiles.cv || uploadedFiles.nationalIdFront || uploadedFiles.nationalIdBack;
    // Re-process whenever documents changed since the last run, even if old results exist
    if (currentStep === 3 && !isProcessing && (!structuredData || documentsChanged)) {
      if (hasFiles) {
        console.log('🚀 Auto-triggering document processing for Step 3');
        processDocuments();
      } else {
        console.warn('⚠️ No files uploaded, cannot process');
      }
    }
  }, [currentStep, isProcessing, structuredData, documentsChanged, uploadedFiles.cv, uploadedFiles.nationalIdFront, uploadedFiles.nationalIdBack]);

  // Auto-advance from Step 3 to Step 4 after successful processing
  useEffect(() => {
    if (currentStep === 3 && structuredData && !isProcessing && !documentsChanged) {
      console.log('✅ Processing complete, auto-advancing to Step 4 (Review)');
      setTimeout(() => {
        setCurrentStep(4);
      }, 2000); // 2 second delay to show success state
    }
  }, [currentStep, structuredData, isProcessing, documentsChanged]);

  const processDocuments = async () => {
    console.log('🚀 processDocuments function called');
    setIsProcessing(true);

    try {
      // Convert file to base64 for JSON transmission
      let cvFileBase64 = null;
      let cvFileName = null;
      let cvFileType = null;
      let cvFileSize = null;

      if (uploadedFiles.cv) {
        console.log('📄 Processing CV file...');
        const file = uploadedFiles.cv;
        cvFileName = file.name;
        cvFileType = file.type;
        cvFileSize = file.size;
        console.log('📄 CV details:', { name: cvFileName, type: cvFileType, size: cvFileSize });
        
        // Convert to base64
        const reader = new FileReader();
        cvFileBase64 = await new Promise((resolve, reject) => {
          reader.onload = () => {
            const result = reader.result as string;
            // Remove data:mime-type;base64, prefix
            resolve(result.split(',')[1]);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        console.log('✅ CV converted to base64, length:', cvFileBase64.length);
      } else {
        console.log('ℹ️ No CV file uploaded');
      }

      // Process National ID Front
      let nationalIdFrontBase64 = null;
      if (uploadedFiles.nationalIdFront) {
        const file = uploadedFiles.nationalIdFront;
        const reader = new FileReader();
        nationalIdFrontBase64 = await new Promise((resolve, reject) => {
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      // Process National ID Back
      let nationalIdBackBase64 = null;
      if (uploadedFiles.nationalIdBack) {
        const file = uploadedFiles.nationalIdBack;
        const reader = new FileReader();
        nationalIdBackBase64 = await new Promise((resolve, reject) => {
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      // Create JSON payload
      const payload = {
        cvFile: cvFileBase64 ? {
          data: cvFileBase64,
          name: cvFileName,
          type: cvFileType,
          size: cvFileSize
        } : null,
        nationalIdFront: nationalIdFrontBase64 ? {
          data: nationalIdFrontBase64,
          name: uploadedFiles.nationalIdFront.name,
          type: uploadedFiles.nationalIdFront.type,
          size: uploadedFiles.nationalIdFront.size
        } : null,
        nationalIdBack: nationalIdBackBase64 ? {
          data: nationalIdBackBase64,
          name: uploadedFiles.nationalIdBack.name,
          type: uploadedFiles.nationalIdBack.type,
          size: uploadedFiles.nationalIdBack.size
        } : null,
        linkedinUrl: linkedInUrl || (isConnected && linkedInProfile ? `https://www.linkedin.com/in/${linkedInProfile.id}` : null),
        linkedinData: isConnected ? linkedInProfile : null
      };

      console.log('📤 Prepared payload:', {
        hasCvFile: !!payload.cvFile,
        hasLinkedinUrl: !!payload.linkedinUrl,
        cvFileName: payload.cvFile?.name,
        linkedinUrl: payload.linkedinUrl
      });

      // Stage 1 (collect) + Stage 2 (resolve) run inside one call; the function reports both.
      console.log('🔄 Calling process-cv edge function (collect + resolve)...');
      setProcessingStage('collect');
      
      const { data: result, error } = await supabase.functions.invoke('process-cv', {
        body: { ...payload, mode: 'collect' }
      });

      if (error) {
        console.error('❌ Edge function error:', error);
        throw new Error(`Edge function failed: ${error.message}`);
      }

      if (!result) {
        throw new Error('No response from edge function');
      }
      console.log('✅ Processing completed:', result);

      if (result.structuredData) {
        setProcessingStage('resolve');
        const processedStructuredData = result.structuredData;
        const extractedText = result.extractedText || 'Documents processed successfully';
        
        setExtractedData(extractedText);
        setDocumentsChanged(false);
        setStructuredData(processedStructuredData);
        setFieldSources(result.fieldSources || null);
        setPoolSources(result.sources || []);

        if (result.warnings) {
          console.warn('⚠️ Some sources could not be read:', result.warnings);
          toast({
            title: "Some sources were skipped",
            description: Object.keys(result.warnings).map((k) => k.replace(/_/g, ' ')).join(', ') + ' — the rest of your profile was still filled.',
          });
        }
        
        // Auto-save processed data immediately
        if (user?.id) {
          const saveResult = await autoSaveProcessedData(processedStructuredData, user.id, result.fieldSources);
          if (saveResult.success) {
            toast({
              title: "Processing Complete",
              description: `Profile filled from ${result.sources?.length || 0} source(s) in your data pool and auto-saved.`,
            });
          } else {
            toast({
              title: "Processing Complete",
              description: "Documents processed. Auto-save had issues but data is backed up locally.",
              variant: "default",
            });
          }
        } else {
          toast({
            title: "Processing Complete", 
            description: "Your documents have been processed successfully.",
          });
        }
        setProcessingStage('done');
        
        // Don't automatically advance step here - let the useEffect handle it
        console.log('✅ Processing completed successfully');
      } else {
        throw new Error(result.error || 'No structured data received from processing');
      }

    } catch (error) {
      console.error('💥 Error processing documents:', error);
      setProcessingStage('idle');
      
      toast({
        title: "Processing Failed", 
        description: error.message || "Failed to process your documents. Please try again.",
        variant: "destructive",
      });
      
      // Stay on current step so user can retry or go back
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = async (file: File, type: 'cv' | 'nationalIdFront' | 'nationalIdBack') => {
    console.log(`📁 Uploading ${type}:`, file.name, 'Size:', file.size);
    
    // Basic validation
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      toast({
        title: "File too large",
        description: "Please select a file smaller than 10MB.",
        variant: "destructive",
      });
      return;
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a PDF, JPG, or PNG file.",
        variant: "destructive",
      });
      return;
    }

    // New documents invalidate any previously processed results
    invalidatePreviousRun();
    setUploadedFiles(prev => ({
      ...prev,
      [type]: file
    }));

    toast({
      title: "File uploaded",
      description: `${file.name} has been uploaded successfully.`,
    });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, type: 'cv' | 'nationalIdFront' | 'nationalIdBack') => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(file, type);
    }
  };

  const removeFile = (type: 'cv' | 'nationalIdFront' | 'nationalIdBack') => {
    invalidatePreviousRun();
    setUploadedFiles(prev => ({
      ...prev,
      [type]: null
    }));
    
    // Reset file input
    if (type === 'cv' && cvInputRef.current) {
      cvInputRef.current.value = '';
    } else if (type === 'nationalIdFront' && nationalIdFrontInputRef.current) {
      nationalIdFrontInputRef.current.value = '';
    } else if (type === 'nationalIdBack' && nationalIdBackInputRef.current) {
      nationalIdBackInputRef.current.value = '';
    }
  };

  const steps = [
    { number: 1, title: "Documents", icon: Upload },
    { number: 2, title: "LinkedIn", icon: Linkedin },
    { number: 3, title: "Processing", icon: Clock },
    { number: 4, title: "Review", icon: User },
    { number: 5, title: "Consent", icon: CheckCircle },
  ];

  const progressPercentage = (currentStep / steps.length) * 100;

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <Upload className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Upload Your Documents</h2>
              <p className="text-muted-foreground">
                Please upload your CV and both sides of your National ID
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {/* CV Upload */}
              <div className="space-y-4">
                <Label htmlFor="cv-upload" className="text-base font-medium">
                  Curriculum Vitae (CV) *
                </Label>
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
                  {uploadedFiles.cv ? (
                    <div className="space-y-2">
                      <FileText className="h-8 w-8 text-success mx-auto" />
                      <p className="text-sm font-medium">{uploadedFiles.cv.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(uploadedFiles.cv.size / 1024 / 1024).toFixed(1)} MB
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeFile('cv')}
                        className="mt-2"
                      >
                        <X className="h-4 w-4 mr-1" />
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
                      <div>
                        <Button
                          variant="outline"
                          onClick={() => cvInputRef.current?.click()}
                          className="mb-2"
                        >
                          Choose File
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          PDF, JPG, PNG up to 10MB
                        </p>
                      </div>
                    </div>
                  )}
                  <input
                    ref={cvInputRef}
                    id="cv-upload"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, 'cv')}
                    className="hidden"
                  />
                </div>
              </div>

              {/* National ID Front Upload */}
              <div className="space-y-4">
                <Label htmlFor="id-front-upload" className="text-base font-medium">
                  National ID - Front Side
                </Label>
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
                  {uploadedFiles.nationalIdFront ? (
                    <div className="space-y-2">
                      <IdCard className="h-8 w-8 text-success mx-auto" />
                      <p className="text-sm font-medium">{uploadedFiles.nationalIdFront.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(uploadedFiles.nationalIdFront.size / 1024 / 1024).toFixed(1)} MB
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeFile('nationalIdFront')}
                        className="mt-2"
                      >
                        <X className="h-4 w-4 mr-1" />
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
                      <div>
                        <Button
                          variant="outline"
                          onClick={() => nationalIdFrontInputRef.current?.click()}
                          className="mb-2"
                        >
                          Choose File
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          JPG, PNG up to 10MB
                        </p>
                      </div>
                    </div>
                  )}
                  <input
                    ref={nationalIdFrontInputRef}
                    id="id-front-upload"
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, 'nationalIdFront')}
                    className="hidden"
                  />
                </div>
              </div>

              {/* National ID Back Upload */}
              <div className="space-y-4">
                <Label htmlFor="id-back-upload" className="text-base font-medium">
                  National ID - Back Side
                </Label>
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
                  {uploadedFiles.nationalIdBack ? (
                    <div className="space-y-2">
                      <IdCard className="h-8 w-8 text-success mx-auto" />
                      <p className="text-sm font-medium">{uploadedFiles.nationalIdBack.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(uploadedFiles.nationalIdBack.size / 1024 / 1024).toFixed(1)} MB
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeFile('nationalIdBack')}
                        className="mt-2"
                      >
                        <X className="h-4 w-4 mr-1" />
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
                      <div>
                        <Button
                          variant="outline"
                          onClick={() => nationalIdBackInputRef.current?.click()}
                          className="mb-2"
                        >
                          Choose File
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          JPG, PNG up to 10MB
                        </p>
                      </div>
                    </div>
                  )}
                  <input
                    ref={nationalIdBackInputRef}
                    id="id-back-upload"
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, 'nationalIdBack')}
                    className="hidden"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-6">
              <div></div>
              <Button 
                onClick={() => setCurrentStep(2)}
                disabled={!uploadedFiles.cv && (!uploadedFiles.nationalIdFront || !uploadedFiles.nationalIdBack)}
                className="bg-gradient-primary"
              >
                <ArrowRight className="h-4 w-4 mr-2" />
                Continue to LinkedIn
              </Button>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <Linkedin className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Connect Your LinkedIn</h2>
              <p className="text-muted-foreground">
                Connect your LinkedIn profile or provide your LinkedIn URL to enhance your profile
              </p>
            </div>

            <div className="space-y-6">
              {/* Manual LinkedIn URL */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Provide LinkedIn URL</h3>
                <div className="space-y-2">
                  <Label htmlFor="linkedinUrl">LinkedIn Profile URL</Label>
                  <Input
                    id="linkedinUrl"
                    type="url"
                    placeholder="https://www.linkedin.com/in/your-profile"
                    value={linkedInUrl}
                    onChange={(e) => setLinkedInUrl(e.target.value)}
                    className="w-full"
                  />
                  <p className="text-sm text-muted-foreground">
                    Optional: Provide your LinkedIn profile URL to extract additional professional information
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-6">
              <Button 
                variant="outline" 
                onClick={() => setCurrentStep(1)}
              >
                Back to Documents
              </Button>
              <Button 
                onClick={() => setCurrentStep(3)}
                className="bg-gradient-primary"
              >
                Continue to Processing
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              {structuredData && !isProcessing ? (
                <CheckCircle className="h-16 w-16 text-green-600 mx-auto mb-4" />
              ) : (
                <Clock className="h-16 w-16 text-primary mx-auto mb-4 animate-spin" />
              )}
              <h2 className="text-2xl font-bold mb-2">
                {structuredData && !isProcessing ? 'Processing Complete!' : 'Processing Your Information'}
              </h2>
              <p className="text-muted-foreground">
                {structuredData && !isProcessing 
                  ? 'Your documents have been successfully processed. Redirecting to review...'
                  : 'We\'re analyzing your documents and LinkedIn profile to extract your professional information'
                }
              </p>
            </div>

            <div className="space-y-4">
              {(() => {
                const collectDone = processingStage === 'resolve' || processingStage === 'done' || !!structuredData;
                const resolveDone = processingStage === 'done' || (!!structuredData && !isProcessing);
                const collectActive = processingStage === 'collect';
                const resolveActive = processingStage === 'resolve';
                const dot = (done: boolean, active: boolean) =>
                  `h-2.5 w-2.5 rounded-full ${done ? 'bg-green-600' : active ? 'bg-primary animate-pulse' : 'bg-border'}`;
                const requested = [
                  uploadedFiles.cv && 'CV',
                  (uploadedFiles.nationalIdFront || uploadedFiles.nationalIdBack) && 'National ID',
                  linkedInUrl && 'LinkedIn',
                ].filter(Boolean).join(', ');
                return (
                  <div className="bg-muted/50 p-6 rounded-lg space-y-5">
                    <div>
                      <div className="flex items-center space-x-3">
                        <div className={dot(collectDone, collectActive)}></div>
                        <span className="text-sm font-medium">
                          {collectDone ? '✓ Stage 1 — Sources collected into your data pool' : 'Stage 1 — Collecting sources into your data pool…'}
                        </span>
                      </div>
                      <p className="ml-6 mt-1 text-xs text-muted-foreground">
                        {collectDone && poolSources.length
                          ? `Pool now holds: ${poolSources.map((s) => s.source_type.replace('_', ' ')).join(', ')}`
                          : `Reading ${requested || 'your documents'} with OCR and profile scraping`}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center space-x-3">
                        <div className={dot(resolveDone, resolveActive)}></div>
                        <span className="text-sm font-medium">
                          {resolveDone ? '✓ Stage 2 — Profile fields filled from the pool' : 'Stage 2 — Filling profile fields from the pool…'}
                        </span>
                      </div>
                      <p className="ml-6 mt-1 text-xs text-muted-foreground">
                        Each field is searched across all sources with clear priority rules; the winning source is tagged on every value.
                      </p>
                    </div>
                  </div>
                );
              })()}

              {isProcessing && (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">
                    This may take a few moments. Please wait...
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-6">
              <Button 
                variant="outline" 
                onClick={() => setCurrentStep(2)}
                disabled={isProcessing}
              >
                Back to LinkedIn
              </Button>
              <Button 
                onClick={() => setCurrentStep(4)}
                disabled={!structuredData || isProcessing}
                className="bg-gradient-primary"
              >
                {structuredData && !isProcessing ? (
                  <>
                    Continue to Review
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Processing...
                  </>
                )}
              </Button>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <User className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Review Your Information</h2>
              <p className="text-muted-foreground">
                Please review and edit your extracted information before proceeding
              </p>
            </div>

            {structuredData ? (
              <StructuredDataDisplay 
                extractedData={extractedData}
                structuredData={structuredData}
                fieldSources={fieldSources}
                onSave={handleSaveStructuredData}
              />
            ) : (
              <div className="text-center py-8">
                <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No data available to review</p>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-6">
              <div className="flex flex-wrap gap-2">
                <Button 
                  variant="outline" 
                  onClick={() => setCurrentStep(3)}
                >
                  Back to Processing
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={resetIntake}
                >
                  Update my data (upload new sources)
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={refillFromPool}
                  disabled={isProcessing}
                  title="Rebuild the fields from the sources already saved in your data pool, without re-reading documents"
                >
                  {isProcessing ? <Clock className="h-4 w-4 mr-2 animate-spin" /> : null}
                  Re-fill from saved sources
                </Button>
              </div>
              <Button 
                onClick={() => setCurrentStep(5)}
                disabled={!structuredData}
                className="bg-gradient-primary"
              >
                Continue to Consent
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <CheckCircle className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Consent & Completion</h2>
              <p className="text-muted-foreground">
                Please review and accept our terms to complete your onboarding
              </p>
            </div>

            <div className="space-y-4 max-w-md mx-auto">
              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="terms"
                  checked={consentData.termsAccepted}
                  onChange={(e) => handleConsentChange('termsAccepted', e.target.checked)}
                  className="mt-1"
                />
                <label htmlFor="terms" className="text-sm">
                  I accept the Terms and Conditions and understand that my information will be used for onboarding purposes
                </label>
              </div>

              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="privacy"
                  checked={consentData.privacyAccepted}
                  onChange={(e) => handleConsentChange('privacyAccepted', e.target.checked)}
                  className="mt-1"
                />
                <label htmlFor="privacy" className="text-sm">
                  I have read and accept the Privacy Policy regarding the collection and use of my personal data
                </label>
              </div>

              <div className="flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="dataProcessing"
                  checked={consentData.dataProcessingAccepted}
                  onChange={(e) => handleConsentChange('dataProcessingAccepted', e.target.checked)}
                  className="mt-1"
                />
                <label htmlFor="dataProcessing" className="text-sm">
                  I consent to the processing of my data including CV analysis and LinkedIn profile information
                </label>
              </div>
            </div>

            <div className="flex justify-between pt-6">
              <Button 
                variant="outline" 
                onClick={() => setCurrentStep(4)}
              >
                Back to Review
              </Button>
              <Button 
                onClick={submitFinalData}
                disabled={!consentData.termsAccepted || !consentData.privacyAccepted || !consentData.dataProcessingAccepted || isSubmitting}
                className="bg-gradient-primary"
              >
                {isSubmitting || isRetrying ? (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    {isRetrying ? `Retrying... (${attemptCount}/3)` : 'Submitting...'}
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Complete Onboarding
                  </>
                )}
              </Button>
            </div>
          </div>
        );

      default:
        return (
          <div className="text-center py-12">
            <AlertCircle className="h-16 w-16 text-destructive mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-2">Unknown Step</h2>
            <p className="text-muted-foreground mb-6">
              Something went wrong. Please start over.
            </p>
            <Button 
              onClick={() => setCurrentStep(1)} 
              className="bg-gradient-primary"
            >
              Start Over
            </Button>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-secondary/20 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        {/* Progress Header */}
        <Card className="mb-8 shadow-card">
          <CardHeader>
            <div className="flex items-center justify-between mb-4">
              <div>
                <CardTitle className="text-2xl">Employee Onboarding</CardTitle>
                <CardDescription>Complete your profile in a few simple steps</CardDescription>
              </div>
              <Badge variant="outline" className="px-3 py-1">
                Step {currentStep} of {steps.length}
              </Badge>
            </div>
            
            <Progress value={progressPercentage} className="h-2 mb-4" />
            
            <div className="flex justify-between">
              {steps.map((step) => (
                <div 
                  key={step.number}
                  className={`flex flex-col items-center text-center ${
                    step.number <= currentStep ? 'text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <div className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-medium mb-1 ${
                    step.number <= currentStep 
                      ? 'bg-primary text-white' 
                      : 'bg-muted text-muted-foreground'
                  }`}>
                    {step.number < currentStep ? (
                      <CheckCircle className="h-4 w-4" />
                    ) : (
                      step.number
                    )}
                  </div>
                  <span className="text-xs font-medium hidden sm:block">{step.title}</span>
                </div>
              ))}
            </div>
          </CardHeader>
        </Card>

        {/* Step Content */}
        <Card className="shadow-card">
          <CardContent className="p-8">
            {renderStepContent()}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default EmployeeIntake;