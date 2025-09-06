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
import { ProgressRecoveryIndicator } from "@/components/ProgressRecoveryIndicator";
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
    clearSavedData,
    serializeFiles
  } = useDataPersistence();
  const { isRetrying, attemptCount, executeWithRetry } = useRetry();
  const { 
    isConnecting, 
    isConnected, 
    linkedInProfile, 
    connectLinkedIn, 
    disconnectLinkedIn, 
    handleLinkedInCallback,
    checkLinkedInConnection 
  } = useLinkedInAuth();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [uploadedFiles, setUploadedFiles] = useState({
    cv: null,
    nationalIdFront: null,
    nationalIdBack: null
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [structuredData, setStructuredData] = useState(null);
  const [consentData, setConsentData] = useState({
    termsAccepted: false,
    privacyAccepted: false,
    dataProcessingAccepted: false
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dataRecovered, setDataRecovered] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);
  const [filesNeedReupload, setFilesNeedReupload] = useState(false);

  const handleSaveStructuredData = async (editedData) => {
    setStructuredData(editedData);
    
    // Save to session storage immediately
    saveToSession({ structuredData: editedData });
    
    // Auto-save to database if user is authenticated
    if (user?.id) {
      const result = await autoSaveProcessedData(editedData, user.id);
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

  // Enhanced authentication and data recovery effect
  useEffect(() => {
    if (authLoading) return;
    
    if (!user) {
      navigate('/auth');
      return;
    }

    // Check for LinkedIn OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('linkedin') === 'callback') {
      console.log('🔗 Processing LinkedIn OAuth callback');
      setIsRecovering(true); // Show loading state during callback processing
      
      handleLinkedInCallback().then((success) => {
        // Clean up URL parameters
        window.history.replaceState({}, document.title, window.location.pathname);
        console.log('✅ LinkedIn callback processed and URL cleaned', { success });
        
        if (success) {
          // Refresh LinkedIn connection status after successful connection
          checkLinkedInConnection();
        }
      }).catch((error) => {
        console.error('❌ LinkedIn callback error:', error);
        toast({
          title: "LinkedIn Connection Failed",
          description: "There was an issue connecting your LinkedIn account. Please try again.",
          variant: "destructive",
        });
      }).finally(() => {
        setIsRecovering(false);
      });
    }

    // Enhanced progress recovery
    if (!dataRecovered) {
      const savedData = loadFromSession();
      if (savedData) {
        console.log('🔄 Starting enhanced progress recovery', { 
          step: savedData.currentStep, 
          hasFiles: !!savedData.uploadedFiles,
          filesNeedReupload: savedData.filesNeedReupload 
        });
        
        setIsRecovering(true);
        
        setTimeout(() => {
          // Restore state
          if (savedData.currentStep) setCurrentStep(savedData.currentStep);
          if (savedData.uploadedFiles) {
            setUploadedFiles(prev => ({
              cv: savedData.uploadedFiles.cv || prev.cv,
              nationalIdFront: savedData.uploadedFiles.nationalIdFront || prev.nationalIdFront,
              nationalIdBack: savedData.uploadedFiles.nationalIdBack || prev.nationalIdBack,
            }));
          }
          if (savedData.extractedData) setExtractedData(savedData.extractedData);
          if (savedData.structuredData) setStructuredData(savedData.structuredData);
          if (savedData.consentData) setConsentData(savedData.consentData);
          if (savedData.filesNeedReupload) setFilesNeedReupload(true);
          
          setDataRecovered(true);
          setIsRecovering(false);
          
          // Enhanced user feedback
          if (savedData.structuredData || savedData.currentStep > 1) {
            const message = savedData.filesNeedReupload 
              ? "Progress restored! Please re-upload your files to continue." 
              : "Your previous session has been fully restored.";
            
            toast({
              title: "Progress Restored",
              description: message,
              variant: "default",
            });
            
            console.log('✅ Progress recovery completed successfully');
          }
        }, 1500); // Slightly longer delay for better UX
      }
    }
  }, [user, authLoading, navigate, loadFromSession, dataRecovered, toast, handleLinkedInCallback]);

  // Enhanced auto-save with debouncing and error handling
  useEffect(() => {
    if (dataRecovered && user && !isRecovering) {
      // Debounce auto-save to prevent excessive calls
      const timeoutId = setTimeout(async () => {
        try {
          await saveToSession({
            currentStep,
            uploadedFiles,
            extractedData,
            structuredData,
            consentData
          });
          console.log('💾 Auto-save completed', { step: currentStep });
        } catch (error) {
          console.error('❌ Auto-save failed:', error);
        }
      }, 1000);
      
      return () => clearTimeout(timeoutId);
    }
  }, [currentStep, uploadedFiles, extractedData, structuredData, consentData, saveToSession, dataRecovered, user, isRecovering]);

  const processDocuments = async () => {
    console.log('🚀 processDocuments function called');
    setIsProcessing(true);
    setCurrentStep(3);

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
        linkedinUrl: isConnected && linkedInProfile ? `https://www.linkedin.com/in/${linkedInProfile.id}` : null,
        linkedinData: isConnected ? linkedInProfile : null
      };

      console.log('📤 Prepared payload:', {
        hasCvFile: !!payload.cvFile,
        hasLinkedinUrl: !!payload.linkedinUrl,
        cvFileName: payload.cvFile?.name,
        linkedinUrl: payload.linkedinUrl
      });

      // Use Supabase client instead of direct fetch
      console.log('🔄 Calling process-cv edge function via Supabase client...');
      
      const { data: result, error } = await supabase.functions.invoke('process-cv', {
        body: payload
      });

      if (error) {
        console.error('❌ Edge function error:', error);
        throw new Error(`Edge function failed: ${error.message}`);
      }

      if (!result) {
        throw new Error('No response from edge function');
      }
      console.log('✅ Processing completed:', result);

      if (result.structuredData || result.data?.structuredData) {
        const processedStructuredData = result.structuredData || result.data.structuredData;
        const extractedText = result.extractedText || result.data?.extractedText || 'CV processed successfully';
        
        setExtractedData(extractedText);
        setStructuredData(processedStructuredData);
        
        // Auto-save processed data immediately
        if (user?.id) {
          const saveResult = await autoSaveProcessedData(processedStructuredData, user.id);
          if (saveResult.success) {
            toast({
              title: "Processing Complete",
              description: "Your documents have been processed and auto-saved successfully.",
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
        
        setCurrentStep(4);
      } else {
        throw new Error('No structured data received from processing');
      }

    } catch (error) {
      console.error('💥 Error processing documents:', error);
      
      toast({
        title: "Processing Failed", 
        description: error.message || "Failed to process your documents. Please try again.",
        variant: "destructive",
      });
      
      setCurrentStep(2);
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
    { number: 1, title: "Documents", icon: FileText },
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
              <FileText className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Upload Your Documents</h2>
              <p className="text-muted-foreground">
                Please upload your CV and both sides of your National ID to get started
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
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
                Continue
                <ArrowRight className="h-4 w-4 ml-2" />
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
                Enhance your profile with professional information from LinkedIn
              </p>
            </div>

            <div className="space-y-6 max-w-md mx-auto">
              {isConnected && linkedInProfile ? (
                <div className="bg-success/10 border border-success/20 rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="h-12 w-12 bg-primary rounded-full flex items-center justify-center">
                        <Linkedin className="h-6 w-6 text-primary-foreground" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-foreground">
                          {linkedInProfile.localizedFirstName} {linkedInProfile.localizedLastName}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {linkedInProfile.headline || 'LinkedIn Profile Connected'}
                        </p>
                        {linkedInProfile.email && (
                          <p className="text-xs text-muted-foreground">
                            {linkedInProfile.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <CheckCircle className="h-5 w-5 text-success" />
                  </div>
                  
                  <div className="flex space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={disconnectLinkedIn}
                      className="text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center space-y-4">
                  <Linkedin className="h-12 w-12 text-muted-foreground mx-auto" />
                  <div className="space-y-2">
                    <h3 className="font-semibold">Connect Your LinkedIn</h3>
                    <p className="text-sm text-muted-foreground">
                      Connect your LinkedIn profile to automatically import your professional information
                    </p>
                  </div>
                  
                   <Button
                    onClick={async () => {
                      try {
                        setIsRecovering(true);
                        console.log('💾 Saving progress before LinkedIn OAuth');
                        
                        // Enhanced progress saving before OAuth
                        const saveSuccess = await saveToSession({
                          currentStep,
                          uploadedFiles,
                          extractedData,
                          structuredData,
                          consentData
                        });
                        
                        if (!saveSuccess) {
                          toast({
                            title: "Save Error",
                            description: "Could not save progress. Please try again.",
                            variant: "destructive",
                          });
                          return;
                        }
                        
                        console.log('✅ Progress saved, initiating LinkedIn OAuth');
                        connectLinkedIn();
                      } catch (error) {
                        console.error('❌ Error saving progress before LinkedIn OAuth:', error);
                        toast({
                          title: "Connection Error",
                          description: "Failed to prepare for LinkedIn connection. Please try again.",
                          variant: "destructive",
                        });
                      } finally {
                        setIsRecovering(false);
                      }
                    }}
                    disabled={isConnecting || isRecovering}
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isConnecting || isRecovering ? (
                      <>
                        <Clock className="h-4 w-4 mr-2 animate-spin" />
                        {isRecovering ? 'Saving...' : 'Connecting...'}
                      </>
                    ) : (
                      <>
                        <Linkedin className="h-4 w-4 mr-2" />
                        Connect LinkedIn
                      </>
                    )}
                  </Button>
                  
                  <p className="text-xs text-muted-foreground">
                    This step is optional but helps us create a more complete profile
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-6">
              <Button 
                variant="outline" 
                onClick={() => setCurrentStep(1)}
              >
                Back
              </Button>
              <Button 
                onClick={processDocuments}
                className="bg-gradient-primary"
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Process Documents
                    <ArrowRight className="h-4 w-4 ml-2" />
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
                onSave={handleSaveStructuredData}
              />
            ) : (
              <div className="text-center py-8">
                <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No data available to review</p>
              </div>
            )}

            <div className="flex justify-between pt-6">
              <Button 
                variant="outline" 
                onClick={() => setCurrentStep(2)}
              >
                Back to LinkedIn
              </Button>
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
            <Clock className="h-16 w-16 text-primary mx-auto mb-4 animate-spin" />
            <h2 className="text-2xl font-bold mb-2">Processing Your Documents</h2>
            <p className="text-muted-foreground mb-6">
              Our AI is extracting and enriching your information...
            </p>
            <div className="max-w-md mx-auto space-y-3">
              <div className="flex items-center text-sm">
                <CheckCircle className="h-4 w-4 text-success mr-2" />
                Documents uploaded successfully
              </div>
              <div className="flex items-center text-sm">
                {isProcessing ? (
                  <Clock className="h-4 w-4 text-primary mr-2 animate-spin" />
                ) : (
                  <CheckCircle className="h-4 w-4 text-success mr-2" />
                )}
                Extracting data from CV...
              </div>
              {isConnected && linkedInProfile && (
                <div className="flex items-center text-sm">
                  {isProcessing ? (
                    <Clock className="h-4 w-4 text-primary mr-2 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4 text-success mr-2" />
                  )}
                  Processing LinkedIn profile...
                </div>
              )}
              {isSaving && (
                <div className="flex items-center text-sm">
                  <Clock className="h-4 w-4 text-primary mr-2 animate-spin" />
                  Auto-saving your data...
                </div>
              )}
              {lastAutoSave && (
                <div className="flex items-center text-sm text-success">
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Auto-saved at {lastAutoSave.toLocaleTimeString()}
                </div>
              )}
            </div>
            {!isProcessing && (
              <Button 
                onClick={() => setCurrentStep(4)} 
                className="mt-8 bg-gradient-primary"
              >
                Continue to Review
              </Button>
            )}
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-secondary/20 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        {/* Progress Recovery Indicator */}
        <ProgressRecoveryIndicator 
          isRecovering={isRecovering}
          hasRecovered={dataRecovered}
          filesNeedReupload={filesNeedReupload}
          onRetryUpload={() => setCurrentStep(1)}
        />
        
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