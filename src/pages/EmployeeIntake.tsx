import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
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
import VoiceAssistant from "@/components/VoiceAssistant";

const EmployeeIntake = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(1);
  const [uploadedFiles, setUploadedFiles] = useState({
    cv: null,
    nationalId: null,
    linkedinConnected: false
  });
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [structuredData, setStructuredData] = useState(null);
  const [consentData, setConsentData] = useState({
    termsAccepted: false,
    privacyAccepted: false,
    dataProcessingAccepted: false
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSaveStructuredData = (editedData) => {
    setStructuredData(editedData);
    toast({
      title: "Changes Saved",
      description: "Your information has been updated successfully.",
    });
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

      // Get current user session (must be logged in)
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.user) {
        console.error('User not authenticated.', sessionError);
        throw new Error('Please log in to continue.');
      }

      const userId = session.user.id;
      console.log('✅ User authenticated:', userId);

      // Upsert data to Supabase
      console.log('💾 Saving employee data to database...');
      
      const { data, error } = await supabase
        .from('employee_results')
        .upsert(
          {
            user_id: userId,
            structured_data: structuredData,
            processing_status: 'completed',
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id' } // Ensures insert or update on conflict
        )
        .select(); // Returns the saved row for debugging

      if (error) {
        console.error('Supabase insert/update error:', error);
        // Backup to sessionStorage for retry
        sessionStorage.setItem('unsavedData', JSON.stringify({
          user_id: userId,
          structured_data: structuredData,
          processing_status: 'completed'
        }));
        throw new Error(`Failed to save data: ${error.message}`);
      }

      console.log('✅ Data successfully saved:', data);
      sessionStorage.removeItem('unsavedData');
      
      toast({
        title: "Success!",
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
        title: "Error",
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
  const nationalIdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/auth');
      }
    };
    checkAuth();
  }, [navigate]);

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

      // Create JSON payload
      const payload = {
        cvFile: cvFileBase64 ? {
          data: cvFileBase64,
          name: cvFileName,
          type: cvFileType,
          size: cvFileSize
        } : null,
        linkedinUrl: linkedinUrl || null
      };

      console.log('📤 Prepared payload:', {
        hasCvFile: !!payload.cvFile,
        hasLinkedinUrl: !!payload.linkedinUrl,
        cvFileName: payload.cvFile?.name,
        linkedinUrl: payload.linkedinUrl
      });

      const functionUrl = 'https://buzlietnzgkfyguerqpw.supabase.co/functions/v1/process-cv';
      let lastError = null;
      let response = null;

      // Retry logic - try up to 3 times
      for (let attempt = 1; attempt <= 3; attempt++) {
        console.log(`🔄 Attempt ${attempt}/3: Calling edge function directly...`);
        
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout
          
          response = await fetch(functionUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY3MjIzNTgsImV4cCI6MjA3MjI5ODM1OH0.iHd0l6hFMQqeVugvaBvFfrZ4fNctX0M8ZEBV7oyu-5s`,
            },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);
          
          if (response.ok) {
            console.log('✅ Edge function call successful');
            break;
          } else {
            const errorText = await response.text();
            lastError = new Error(`HTTP ${response.status}: ${errorText}`);
            console.error(`❌ Attempt ${attempt} failed:`, lastError.message);
          }
        } catch (error) {
          lastError = error;
          console.error(`❌ Attempt ${attempt} failed:`, error.message);
          
          if (attempt < 3) {
            const waitTime = Math.pow(2, attempt) * 1000; // Exponential backoff
            console.log(`⏳ Waiting ${waitTime}ms before next attempt...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
          }
        }
      }

      if (!response || !response.ok) {
        throw lastError || new Error('Failed to process documents after multiple attempts');
      }

      const result = await response.json();
      console.log('✅ Processing completed:', result);

      if (result.structuredData || result.data?.structuredData) {
        const structuredData = result.structuredData || result.data.structuredData;
        const extractedText = result.extractedText || result.data?.extractedText || 'CV processed successfully';
        
        setExtractedData({ extractedText, structuredData });
        setStructuredData(structuredData);
        setCurrentStep(4);
        toast({
          title: "Processing Complete",
          description: "Your documents have been processed successfully.",
        });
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

  const handleFileUpload = async (file: File, type: 'cv' | 'nationalId') => {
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

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, type: 'cv' | 'nationalId') => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(file, type);
    }
  };

  const removeFile = (type: 'cv' | 'nationalId') => {
    setUploadedFiles(prev => ({
      ...prev,
      [type]: null
    }));
    
    // Reset file input
    if (type === 'cv' && cvInputRef.current) {
      cvInputRef.current.value = '';
    } else if (type === 'nationalId' && nationalIdInputRef.current) {
      nationalIdInputRef.current.value = '';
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
                Please upload your CV and National ID to get started
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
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

              {/* National ID Upload */}
              <div className="space-y-4">
                <Label htmlFor="id-upload" className="text-base font-medium">
                  National ID
                </Label>
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
                  {uploadedFiles.nationalId ? (
                    <div className="space-y-2">
                      <IdCard className="h-8 w-8 text-success mx-auto" />
                      <p className="text-sm font-medium">{uploadedFiles.nationalId.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(uploadedFiles.nationalId.size / 1024 / 1024).toFixed(1)} MB
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeFile('nationalId')}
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
                          onClick={() => nationalIdInputRef.current?.click()}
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
                    ref={nationalIdInputRef}
                    id="id-upload"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, 'nationalId')}
                    className="hidden"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-6">
              <div></div>
              <Button 
                onClick={() => setCurrentStep(2)}
                disabled={!uploadedFiles.cv}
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

            <div className="space-y-4 max-w-md mx-auto">
              <div className="space-y-2">
                <Label htmlFor="linkedin-url">LinkedIn Profile URL (Optional)</Label>
                <Input
                  id="linkedin-url"
                  type="url"
                  placeholder="https://linkedin.com/in/yourprofile"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  className="w-full"
                />
              </div>
              
              <p className="text-sm text-muted-foreground">
                We'll use your LinkedIn profile to enrich your professional information
              </p>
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
                {isSubmitting ? (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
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
              {linkedinUrl && (
                <div className="flex items-center text-sm">
                  {isProcessing ? (
                    <Clock className="h-4 w-4 text-primary mr-2 animate-spin" />
                  ) : (
                    <CheckCircle className="h-4 w-4 text-success mr-2" />
                  )}
                  Processing LinkedIn profile...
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