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
  X
} from "lucide-react";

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
  
  const cvInputRef = useRef<HTMLInputElement>(null);
  const nationalIdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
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
        // Include extractedText in the data we store
        const responseData = {
          ...response.data.data,
          extractedText: response.data.extractedText,
          requestId: response.data.requestId,
          timestamp: response.data.timestamp
        };
        setExtractedData(responseData);
        console.log('💾 Data stored in state:', responseData);

        // Save to database
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            console.log('💾 Saving processed data to database...');
            const { error: saveError } = await supabase
              .from('employee_results')
              .insert({
                user_id: session.user.id,
                structured_data: responseData,
                processing_status: 'completed'
              });

            if (saveError) {
              console.error('❌ Failed to save to database:', saveError);
              // Don't throw error here, just log it as the processing was successful
            } else {
              console.log('✅ Successfully saved to database');
            }
          }
        } catch (dbError) {
          console.error('❌ Database save error:', dbError);
          // Don't throw error here, just log it
        }

        toast({
          title: "Success!",
          description: response.data.message || "Your documents have been processed successfully.",
        });
        setTimeout(() => {
          console.log('📋 Moving to review step');
          setCurrentStep(4);
          // Redirect to results page after successful processing
          setTimeout(() => navigate('/results'), 1500);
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
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-2">Review Your 360° Profile</h2>
              <p className="text-muted-foreground">
                Please review and verify the extracted information
              </p>
            </div>
            
            <div className="grid gap-6">
              {/* Extracted Text Display */}
              <Card className="border-dashed">
                <CardHeader>
                  <CardTitle className="flex items-center text-sm">
                    <FileText className="h-4 w-4 mr-2" />
                    Raw Extracted Text
                    <Badge variant="outline" className="ml-auto text-xs">Debug Info</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Textarea 
                    value={extractedData?.extractedText || "No text extracted"} 
                    readOnly 
                    className="min-h-[100px] text-xs font-mono"
                    placeholder="Extracted text will appear here..."
                  />
                </CardContent>
              </Card>

              {/* Personal Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <User className="h-5 w-5 mr-2" />
                    Personal Information
                    <Badge variant="secondary" className="ml-auto">Auto-filled</Badge>
                  </CardTitle>
                </CardHeader>
                 <CardContent className="grid md:grid-cols-2 gap-4">
                   <div>
                     <Label htmlFor="fullName">Full Name *</Label>
                     <Input 
                       id="fullName" 
                       value={extractedData?.personal?.fullName || ""} 
                       readOnly 
                     />
                   </div>
                   <div>
                     <Label htmlFor="email">Email *</Label>
                     <Input 
                       id="email" 
                       value={extractedData?.personal?.email || ""} 
                       readOnly 
                     />
                   </div>
                   <div>
                     <Label htmlFor="phone">Phone *</Label>
                     <Input 
                       id="phone" 
                       value={extractedData?.personal?.phone || ""} 
                       readOnly 
                     />
                   </div>
                   <div>
                     <Label htmlFor="location">Location *</Label>
                     <Input 
                       id="location" 
                       value={extractedData?.personal?.location || ""} 
                       readOnly 
                     />
                   </div>
                 </CardContent>
              </Card>

              {/* Employment Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Building className="h-5 w-5 mr-2" />
                    Employment Details
                    <Badge variant="secondary" className="ml-auto">From CV</Badge>
                  </CardTitle>
                </CardHeader>
                 <CardContent>
                   <div className="grid md:grid-cols-2 gap-4 mb-4">
                     <div>
                       <Label htmlFor="jobTitle">Current Job Title *</Label>
                       <Input 
                         id="jobTitle" 
                         value={extractedData?.personal?.professionalTitle || extractedData?.employment?.[0]?.title || ""} 
                         readOnly 
                       />
                     </div>
                     <div>
                       <Label htmlFor="company">Current Company *</Label>
                       <Input 
                         id="company" 
                         value={extractedData?.employment?.[0]?.company || ""} 
                         readOnly 
                       />
                     </div>
                   </div>
                   
                   {/* Employment History */}
                   {extractedData?.employment?.length > 0 && (
                     <div className="space-y-3">
                       <h4 className="font-medium text-sm">Employment History</h4>
                       {extractedData.employment.slice(0, 3).map((job, index) => (
                         <div key={index} className="p-3 border rounded-lg bg-muted/50">
                           <div className="flex justify-between items-start mb-1">
                             <div>
                               <p className="font-medium text-sm">{job.title}</p>
                               <p className="text-sm text-muted-foreground">{job.company}</p>
                             </div>
                             <Badge variant="outline" className="text-xs">
                               {job.startDate} - {job.endDate || 'Present'}
                             </Badge>
                           </div>
                           {job.description && (
                             <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{job.description}</p>
                           )}
                         </div>
                       ))}
                     </div>
                   )}
                 </CardContent>
              </Card>

              {/* Skills */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Briefcase className="h-5 w-5 mr-2" />
                    Skills & Expertise
                  </CardTitle>
                </CardHeader>
                 <CardContent>
                   <div className="space-y-3">
                     {extractedData?.skills?.length > 0 ? (
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                         {extractedData.skills.map((skill, index) => (
                           <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                             <div>
                               <span className="font-medium text-sm">{skill}</span>
                               <Badge variant="outline" className="ml-2 text-xs">
                                 CV/LinkedIn
                               </Badge>
                             </div>
                           </div>
                         ))}
                       </div>
                     ) : (
                       <p className="text-muted-foreground text-center py-4">
                         No skills extracted from documents
                       </p>
                     )}
                   </div>

                   {/* Education Section */}
                   {extractedData?.education?.length > 0 && (
                     <div className="mt-6 pt-6 border-t">
                       <h4 className="font-medium text-sm mb-3 flex items-center">
                         <GraduationCap className="h-4 w-4 mr-2" />
                         Education
                       </h4>
                       <div className="space-y-3">
                         {extractedData.education.map((edu, index) => (
                           <div key={index} className="p-3 border rounded-lg bg-muted/50">
                             <div className="flex justify-between items-start">
                               <div>
                                 <p className="font-medium text-sm">{edu.degree}</p>
                                 <p className="text-sm text-muted-foreground">{edu.institution}</p>
                                 {edu.fieldOfStudy && (
                                   <p className="text-xs text-muted-foreground">{edu.fieldOfStudy}</p>
                                 )}
                               </div>
                               {edu.graduationYear && (
                                 <Badge variant="outline" className="text-xs">
                                   {edu.graduationYear}
                                 </Badge>
                               )}
                             </div>
                           </div>
                         ))}
                       </div>
                     </div>
                   )}
                 </CardContent>
              </Card>
            </div>

            <div className="flex justify-between pt-6">
              <Button variant="outline" onClick={() => setCurrentStep(3)}>
                Previous
              </Button>
              <Button onClick={() => setCurrentStep(5)} className="bg-gradient-primary">
                Continue to Consent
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