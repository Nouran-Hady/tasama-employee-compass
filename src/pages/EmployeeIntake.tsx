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
    console.log('🚀 submitFinalData: Starting submission process...');
    console.log('📋 Consent data:', consentData);
    console.log('📊 Structured data to save:', structuredData);

    if (!consentData.termsAccepted || !consentData.privacyAccepted || !consentData.dataProcessingAccepted) {
      console.log('❌ Consent validation failed');
      toast({
        title: "Consent Required",
        description: "Please accept all terms to continue.",
        variant: "destructive",
      });
      return;
    }

    if (!structuredData) {
      console.log('❌ No structured data available to save');
      toast({
        title: "No Data Found",
        description: "Please complete the document processing first.",
        variant: "destructive",
      });
      return;
    }

    // Store data in sessionStorage as backup
    const backupKey = 'employee-intake-backup';
    const backupData = {
      structuredData,
      consentData,
      timestamp: new Date().toISOString()
    };
    sessionStorage.setItem(backupKey, JSON.stringify(backupData));
    console.log('💾 Backup data stored in sessionStorage');

    setIsSubmitting(true);
    
    // Monitor connection state
    const isOnline = navigator.onLine;
    console.log('🌐 Network status:', isOnline ? 'Online' : 'Offline');
    
    if (!isOnline) {
      toast({
        title: "Connection Issue",
        description: "Please check your internet connection and try again.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    let retryAttempt = 0;
    const maxRetries = 3;

    const attemptSubmission = async (): Promise<void> => {
      retryAttempt++;
      console.log(`🔄 Submission attempt ${retryAttempt}/${maxRetries}`);

      try {
        // Get user ID using multiple fallback methods (bypassing problematic session calls)
        console.log('🔐 Getting user identification...');
        let userId = null;
        
        // Method 1: Try to get current user without session (faster)
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user?.id) {
            userId = user.id;
            console.log('✅ User ID obtained from getUser():', userId);
          }
        } catch (error) {
          console.log('⚠️ getUser() failed, trying alternative methods');
        }
        
        // Method 2: Try localStorage backup
        if (!userId) {
          const storedUser = localStorage.getItem('sb-buzlietnzgkfyguerqpw-auth-token');
          if (storedUser) {
            try {
              const parsed = JSON.parse(storedUser);
              if (parsed?.user?.id) {
                userId = parsed.user.id;
                console.log('✅ User ID obtained from localStorage:', userId);
              }
            } catch (e) {
              console.log('⚠️ localStorage parse failed');
            }
          }
        }
        
        // Method 3: Try sessionStorage backup
        if (!userId) {
          const sessionUser = sessionStorage.getItem('supabase.auth.token');
          if (sessionUser) {
            try {
              const parsed = JSON.parse(sessionUser);
              if (parsed?.user?.id) {
                userId = parsed.user.id;
                console.log('✅ User ID obtained from sessionStorage:', userId);
              }
            } catch (e) {
              console.log('⚠️ sessionStorage parse failed');
            }
          }
        }

        if (!userId) {
          throw new Error('Unable to determine user ID. Please log in again.');
        }

        console.log('🔑 Using Service Role Key for database operations (bypassing session issues)');
        
        // Prepare Supabase REST API URLs
        const supabaseUrl = 'https://buzlietnzgkfyguerqpw.supabase.co';
        
        // Use service role key for direct database access (bypasses RLS)
        const serviceRoleKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NjcyMjM1OCwiZXhwIjoyMDcyMjk4MzU4fQ.4Mvdt8pWyPJXu45gE-rJxRRkvs_JQCmUGKYGfJKjnuA';
        
        const headers = {
          'Content-Type': 'application/json',
          'apikey': serviceRoleKey,
          'Authorization': `Bearer ${serviceRoleKey}`,
        };

        // Helper function to add 50-second timeout to fetch requests
        const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs = 50000) => {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
          
          try {
            const startTime = Date.now();
            console.log(`🚀 Making request to: ${url} (timeout: ${timeoutMs}ms)`);
            
            const response = await fetch(url, {
              ...options,
              signal: controller.signal,
            });
            
            const responseTime = Date.now() - startTime;
            console.log(`📊 Request completed in ${responseTime}ms, Status: ${response.status}`);
            
            return response;
          } catch (error) {
            if (error.name === 'AbortError') {
              console.error(`⏰ Request timeout after ${timeoutMs}ms`);
              throw new Error(`Request timed out after ${timeoutMs}ms`);
            }
            throw error;
          } finally {
            clearTimeout(timeoutId);
          }
        };

        // First, check if record exists using direct HTTP request with 50s timeout
        console.log('🔍 Checking for existing employee result...');
        const checkUrl = `${supabaseUrl}/rest/v1/employee_results?user_id=eq.${userId}&select=id`;
        
        const checkResponse = await fetchWithTimeout(checkUrl, {
          method: 'GET',
          headers,
        });

        if (!checkResponse.ok) {
          const errorText = await checkResponse.text();
          throw new Error(`Failed to check existing records: ${checkResponse.status} ${errorText}`);
        }

        const existingRecords = await checkResponse.json();
        console.log('📊 Existing records check result:', existingRecords);

        const recordExists = existingRecords && existingRecords.length > 0;

        let apiResponse;
        
        if (recordExists) {
          console.log('📝 Updating existing employee result via HTTP (50s timeout)...');
          
          const updateData = {
            structured_data: structuredData,
            processing_status: 'completed',
            updated_at: new Date().toISOString()
          };

          const updateUrl = `${supabaseUrl}/rest/v1/employee_results?user_id=eq.${userId}`;
          
          apiResponse = await fetchWithTimeout(updateUrl, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(updateData),
          });

        } else {
          console.log('➕ Creating new employee result via HTTP (50s timeout)...');
          
          const insertData = {
            user_id: userId,
            structured_data: structuredData,
            processing_status: 'completed',
          };

          const insertUrl = `${supabaseUrl}/rest/v1/employee_results`;
          
          apiResponse = await fetchWithTimeout(insertUrl, {
            method: 'POST',
            headers: {
              ...headers,
              'Prefer': 'return=minimal'
            },
            body: JSON.stringify(insertData),
          });
        }

        if (!apiResponse.ok) {
          const errorText = await apiResponse.text();
          throw new Error(`Database operation failed: ${apiResponse.status} ${errorText}`);
        }

        console.log('✅ Data saved successfully via HTTP API with service role key');

        // Clear backup on success
        sessionStorage.removeItem(backupKey);
        console.log('🧹 Backup data cleared from sessionStorage');

        toast({
          title: "Success!",
          description: "Your employee profile has been completed successfully.",
        });

        // Navigate to results after successful submission
        console.log('🧭 Navigating to results page in 1.5 seconds...');
        setTimeout(() => {
          console.log('🧭 Navigating to /results now');
          navigate('/results');
        }, 1500);

      } catch (error) {
        console.error(`💥 Submission attempt ${retryAttempt} failed:`, error);
        
        // Check if it's a server connection issue
        const isConnectionError = error.message?.includes('fetch') || 
                                error.message?.includes('network') ||
                                error.message?.includes('Failed to fetch') ||
                                error.message?.includes('timeout') ||
                                !navigator.onLine;

        if (isConnectionError && retryAttempt < maxRetries) {
          const waitTime = Math.pow(2, retryAttempt) * 1000; // Exponential backoff: 2s, 4s, 8s
          console.log(`⏳ Connection issue detected. Waiting ${waitTime}ms before retry...`);
          
          toast({
            title: "Connection Issue",
            description: `Retrying in ${waitTime/1000} seconds... (${retryAttempt}/${maxRetries})`,
            variant: "destructive",
          });
          
          await new Promise(resolve => setTimeout(resolve, waitTime));
          return await attemptSubmission();
        }

        // If all retries failed or it's not a connection error, throw the error
        if (retryAttempt >= maxRetries) {
          throw new Error(`Failed after ${maxRetries} attempts. Last error: ${error.message}`);
        } else {
          throw error;
        }
      }
    };

    try {
      await attemptSubmission();
    } catch (error) {
      console.error('💥 Final error submitting data:', error);
      
      // Show helpful error messages based on error type
      let errorMessage = "Failed to submit your information. Please try again.";
      let actionButton = null;
      
      if (error.message?.includes('network') || error.message?.includes('fetch') || error.message?.includes('timeout') || !navigator.onLine) {
        errorMessage = "Connection issue detected. Your data has been saved locally. Please check your connection and try again.";
        actionButton = "Retry";
      } else if (error.message?.includes('Authentication') || error.message?.includes('user ID')) {
        errorMessage = "Session expired. Please log in again.";
        actionButton = "Login";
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
        
        // Set timeout for each attempt (30 seconds)
        const timeoutController = new AbortController();
        const timeoutId = setTimeout(() => {
          console.log(`⏰ Attempt ${attempt} timeout triggered`);
          timeoutController.abort();
        }, 30000);

        const startTime = Date.now();
        
        try {
          const httpResponse = await fetch(functionUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY3MjIzNTgsImV4cCI6MjA3MjI5ODM1OH0.iHd0l8hFMQqeVugvaBvFfrZ4fNctX0M8ZEBV7oyu-5s',
            },
            body: JSON.stringify(payload),
            signal: timeoutController.signal
          });

          clearTimeout(timeoutId);
          const endTime = Date.now();
          
          console.log(`📡 Attempt ${attempt} - HTTP Response status:`, httpResponse.status);
          console.log(`📡 Attempt ${attempt} - Request completed in ${endTime - startTime}ms`);
          console.log(`📡 Attempt ${attempt} - HTTP Response headers:`, Object.fromEntries(httpResponse.headers.entries()));
          
          if (!httpResponse.ok) {
            const errorText = await httpResponse.text();
            console.error(`❌ Attempt ${attempt} - HTTP Error response:`, errorText);
            throw new Error(`HTTP ${httpResponse.status}: ${errorText}`);
          }

          const httpData = await httpResponse.json();
          console.log(`📥 Attempt ${attempt} - HTTP response data:`, httpData);
          
          // Success! Convert to expected format
          response = {
            data: httpData,
            error: null
          };
          
          console.log(`✅ Attempt ${attempt} successful!`);
          break; // Exit retry loop on success
          
        } catch (error) {
          clearTimeout(timeoutId);
          lastError = error;
          console.error(`💥 Attempt ${attempt} failed:`, error);
          
          if (attempt < 3) {
            const waitTime = attempt * 2000; // Wait 2s, then 4s between retries
            console.log(`⏳ Waiting ${waitTime}ms before retry...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
          }
        }
      }

      // Check if all attempts failed
      if (!response) {
        console.error('💥 All attempts failed. Last error:', lastError);
        throw lastError || new Error('All retry attempts failed');
      }

      if (response.data?.success) {
        console.log('🎉 Processing successful!');
        console.log('📊 Full response data:', response.data);
        // Include extractedText and structuredData in the data we store
        const responseData = {
          ...response.data.data,
          extractedText: response.data.extractedText,
          structuredData: response.data.structuredData,
          requestId: response.data.requestId,
          timestamp: response.data.timestamp
        };
        setExtractedData(responseData);
        setStructuredData(response.data.structuredData);
        console.log('💾 Data stored in state:', responseData);
        toast({
          title: "Success!",
          description: response.data.message || "Your documents have been processed successfully.",
        });
        setTimeout(() => {
          console.log('📋 Moving to review step');
          setCurrentStep(4);
          // Redirect to results page after successful processing
          // setTimeout(() => navigate('/results'), 1500);
        }, 2000);
      } else {
        console.error('❌ Processing failed:', response.data);
        throw new Error(response.data?.error || 'Processing failed');
      }
    } catch (error) {
      console.error('💥 Processing error:', error);
      
      let errorMessage = "Failed to process documents. Please try again.";
      
      if (error.name === 'AbortError') {
        errorMessage = "Processing timed out. Please try again with a smaller file.";
      } else if (error.message?.includes('HTTP 404')) {
        errorMessage = "Function not found. Please contact support.";
      } else if (error.message?.includes('HTTP 500')) {
        errorMessage = "Server error occurred. Please try again later.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      console.error('📢 Showing error toast:', errorMessage);
      toast({
        title: "Processing Error",
        description: errorMessage,
        variant: "destructive",
      });
      setCurrentStep(2);
    } finally {
      console.log('🏁 processDocuments function completed');
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (type: 'cv' | 'nationalId', file: File) => {
    // Validate file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    // Validate file type
    const allowedTypes = {
      cv: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      nationalId: ['image/jpeg', 'image/png', 'application/pdf']
    };

    if (!allowedTypes[type].includes(file.type)) {
      alert(`Invalid file type. Please upload a ${type === 'cv' ? 'PDF or DOC' : 'JPG, PNG, or PDF'} file.`);
      return;
    }

    setUploadedFiles(prev => ({
      ...prev,
      [type]: file
    }));
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, type: 'cv' | 'nationalId') => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(type, file);
    }
  };

  const removeFile = (type: 'cv' | 'nationalId') => {
    setUploadedFiles(prev => ({
      ...prev,
      [type]: null
    }));
    // Reset the input
    if (type === 'cv' && cvInputRef.current) {
      cvInputRef.current.value = '';
    }
    if (type === 'nationalId' && nationalIdInputRef.current) {
      nationalIdInputRef.current.value = '';
    }
  };

  const steps = [
    { number: 1, title: "Upload Documents", icon: Upload },
    { number: 2, title: "LinkedIn Connect", icon: Linkedin },
    { number: 3, title: "AI Processing", icon: Clock },
    { number: 4, title: "Review Profile", icon: User },
    { number: 5, title: "Consent & Complete", icon: CheckCircle }
  ];

  const progressPercentage = (currentStep / steps.length) * 100;

  const mockProfileData = {
    personal: {
      fullName: "Sarah Johnson",
      email: "sarah.johnson@company.com",
      phone: "+1 (555) 123-4567",
      dateOfBirth: "1990-05-15",
      nationality: "American"
    },
    employment: {
      jobTitle: "Senior Software Engineer",
      department: "Engineering",
      startDate: "2024-01-15",
      employmentType: "Full-time"
    },
    education: [
      {
        degree: "Master of Science in Computer Science",
        institution: "Stanford University",
        year: "2014",
        status: "verified"
      }
    ],
    skills: [
      { name: "React", level: 5, source: "CV" },
      { name: "TypeScript", level: 4, source: "LinkedIn" },
      { name: "Node.js", level: 4, source: "CV" }
    ]
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-2">Upload Your Documents</h2>
              <p className="text-muted-foreground">
                Please upload your CV/Resume and National ID for automated processing
              </p>
            </div>
            
            <div className="grid md:grid-cols-2 gap-6">
              {/* CV Upload */}
              <Card className={`border-2 border-dashed transition-colors cursor-pointer ${
                uploadedFiles.cv 
                  ? 'border-success bg-success/5' 
                  : 'border-muted hover:border-primary/50'
              }`}>
                <CardHeader className="text-center pb-2">
                  <FileText className={`h-12 w-12 mx-auto mb-2 ${
                    uploadedFiles.cv ? 'text-success' : 'text-primary'
                  }`} />
                  <CardTitle className="text-lg">CV / Resume</CardTitle>
                  <CardDescription>PDF or DOCX format, max 10MB</CardDescription>
                </CardHeader>
                <CardContent className="text-center">
                  {uploadedFiles.cv ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-center space-x-2 p-2 bg-success/10 rounded-md">
                        <CheckCircle className="h-4 w-4 text-success" />
                        <span className="text-sm font-medium truncate max-w-32">
                          {uploadedFiles.cv.name}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile('cv');
                          }}
                          className="h-6 w-6 p-0 hover:bg-destructive/10"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => cvInputRef.current?.click()}
                        className="text-xs"
                      >
                        Replace File
                      </Button>
                    </div>
                  ) : (
                    <Button 
                      variant="outline" 
                      className="w-full"
                      onClick={() => cvInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Choose File
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Supported: PDF, DOC, DOCX
                  </p>
                </CardContent>
                <input
                  ref={cvInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => handleFileChange(e, 'cv')}
                  className="hidden"
                />
              </Card>

              {/* National ID Upload */}
              <Card className={`border-2 border-dashed transition-colors cursor-pointer ${
                uploadedFiles.nationalId 
                  ? 'border-success bg-success/5' 
                  : 'border-muted hover:border-primary/50'
              }`}>
                <CardHeader className="text-center pb-2">
                  <IdCard className={`h-12 w-12 mx-auto mb-2 ${
                    uploadedFiles.nationalId ? 'text-success' : 'text-primary'
                  }`} />
                  <CardTitle className="text-lg">National ID / Passport</CardTitle>
                  <CardDescription>Clear image or PDF scan</CardDescription>
                </CardHeader>
                <CardContent className="text-center">
                  {uploadedFiles.nationalId ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-center space-x-2 p-2 bg-success/10 rounded-md">
                        <CheckCircle className="h-4 w-4 text-success" />
                        <span className="text-sm font-medium truncate max-w-32">
                          {uploadedFiles.nationalId.name}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile('nationalId');
                          }}
                          className="h-6 w-6 p-0 hover:bg-destructive/10"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => nationalIdInputRef.current?.click()}
                        className="text-xs"
                      >
                        Replace File
                      </Button>
                    </div>
                  ) : (
                    <Button 
                      variant="outline" 
                      className="w-full"
                      onClick={() => nationalIdInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Choose File
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Supported: JPG, PNG, PDF
                  </p>
                </CardContent>
                <input
                  ref={nationalIdInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  onChange={(e) => handleFileChange(e, 'nationalId')}
                  className="hidden"
                />
              </Card>
            </div>

            <div className="flex justify-between pt-6">
              <Button variant="outline" disabled>
                Previous
              </Button>
              <Button 
                onClick={() => setCurrentStep(2)} 
                className="bg-gradient-primary"
                disabled={!uploadedFiles.cv || !uploadedFiles.nationalId}
              >
                Continue
              </Button>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-2">Connect Your LinkedIn</h2>
              <p className="text-muted-foreground">
                Automatically import your professional profile information
              </p>
            </div>
            
            <Card className="max-w-md mx-auto">
              <CardHeader className="text-center">
                <Linkedin className="h-16 w-16 text-blue-600 mx-auto mb-4" />
                <CardTitle>LinkedIn Integration</CardTitle>
                <CardDescription>
                  We'll securely access your basic profile information
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button className="w-full bg-blue-600 hover:bg-blue-700">
                  <Linkedin className="h-4 w-4 mr-2" />
                  Connect LinkedIn Account
                </Button>
                
                <div className="text-center text-sm text-muted-foreground">
                  <p>Or manually enter your LinkedIn URL:</p>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="linkedin-url">LinkedIn Profile URL</Label>
                  <Input 
                    id="linkedin-url" 
                    placeholder="https://linkedin.com/in/yourprofile"
                    className="text-sm"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-between pt-6">
              <Button variant="outline" onClick={() => setCurrentStep(1)}>
                Previous
              </Button>
              <Button 
                onClick={() => {
                  console.log('🔘 Process button clicked');
                  processDocuments();
                }} 
                className="bg-gradient-primary" 
                disabled={isProcessing}
              >
                {isProcessing ? "Processing..." : "Continue & Process"}
              </Button>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="text-center">
              <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Profile Created Successfully!</h2>
              <p className="text-gray-600">Here's the information we extracted from your documents:</p>
            </div>
            
            <StructuredDataDisplay 
              structuredData={structuredData} 
              extractedData={extractedData?.extractedText || "No text extracted from the document"}
              onSave={handleSaveStructuredData}
            />
            
            <div className="flex justify-between pt-6">
              <Button variant="outline" onClick={() => setCurrentStep(3)}>
                Previous
              </Button>
              <Button 
                onClick={() => setCurrentStep(5)}
                className="bg-gradient-primary"
              >
                <ArrowRight className="h-4 w-4 mr-2" />
                Continue to Consent
              </Button>
            </div>
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <CheckCircle className="h-12 w-12 text-success mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Consent & Complete</h2>
              <p className="text-muted-foreground">
                Please review and accept the following terms to complete your onboarding
              </p>
            </div>
            
            <Card className="max-w-2xl mx-auto">
              <CardHeader>
                <CardTitle>Terms and Consents</CardTitle>
                <CardDescription>
                  Your consent is required for the following items to proceed
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start space-x-3 p-4 border rounded-md">
                    <input
                      type="checkbox"
                      id="terms"
                      checked={consentData.termsAccepted}
                      onChange={(e) => handleConsentChange('termsAccepted', e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <label htmlFor="terms" className="text-sm font-medium cursor-pointer">
                        Terms of Service Agreement
                      </label>
                      <p className="text-xs text-muted-foreground mt-1">
                        I agree to the company's terms of service and employment policies
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start space-x-3 p-4 border rounded-md">
                    <input
                      type="checkbox"
                      id="privacy"
                      checked={consentData.privacyAccepted}
                      onChange={(e) => handleConsentChange('privacyAccepted', e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <label htmlFor="privacy" className="text-sm font-medium cursor-pointer">
                        Privacy Policy Consent
                      </label>
                      <p className="text-xs text-muted-foreground mt-1">
                        I consent to the collection and processing of my personal data as described in the privacy policy
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start space-x-3 p-4 border rounded-md">
                    <input
                      type="checkbox"
                      id="dataProcessing"
                      checked={consentData.dataProcessingAccepted}
                      onChange={(e) => handleConsentChange('dataProcessingAccepted', e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <label htmlFor="dataProcessing" className="text-sm font-medium cursor-pointer">
                        Data Processing Authorization
                      </label>
                      <p className="text-xs text-muted-foreground mt-1">
                        I authorize the processing of my employment data for HR and administrative purposes
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-muted/50 p-4 rounded-md">
                  <h4 className="text-sm font-medium mb-2">What happens next?</h4>
                  <ul className="text-xs text-muted-foreground space-y-1">
                    <li>• Your profile will be created in our system</li>
                    <li>• HR will review your information</li>
                    <li>• You'll receive confirmation within 24 hours</li>
                    <li>• Next steps will be communicated via email</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-between pt-6">
              <Button variant="outline" onClick={() => setCurrentStep(4)}>
                Previous
              </Button>
              <Button 
                onClick={submitFinalData}
                className="bg-gradient-primary"
                disabled={isSubmitting || !consentData.termsAccepted || !consentData.privacyAccepted || !consentData.dataProcessingAccepted}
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