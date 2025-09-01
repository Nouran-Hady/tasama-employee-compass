import { useState, useRef, useEffect } from "react";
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
import { useCVProcessing, ProcessedData } from "@/hooks/useCVProcessing";

const EmployeeIntake = () => {
  const [currentStep, setCurrentStep] = useState(1);
  const [uploadedFiles, setUploadedFiles] = useState({
    cv: null,
    nationalId: null,
    linkedinConnected: false
  });
  const [linkedinUrl, setLinkedinUrl] = useState("");
  
  const cvInputRef = useRef<HTMLInputElement>(null);
  const nationalIdInputRef = useRef<HTMLInputElement>(null);
  
  const { processCV, isProcessing, processingStatus, processedData, resetProcessing } = useCVProcessing();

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

  // Auto-advance to step 4 when processing is complete
  useEffect(() => {
    if (processedData && currentStep === 3) {
      setCurrentStep(4);
    }
  }, [processedData, currentStep]);

  const handleStartProcessing = async () => {
    if (!uploadedFiles.cv) return;
    
    try {
      setCurrentStep(3); // Move to processing step
      await processCV(uploadedFiles.cv, uploadedFiles.nationalId, linkedinUrl);
    } catch (error) {
      // Error handling is done in the hook
      setCurrentStep(2); // Go back to previous step on error
    }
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
              <Button onClick={handleStartProcessing} className="bg-gradient-primary">
                Start AI Processing
              </Button>
            </div>
          </div>
        );

      case 4:
        if (!processedData) {
          return (
            <div className="text-center py-12">
              <AlertCircle className="h-16 w-16 text-warning mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">No Data Available</h2>
              <p className="text-muted-foreground mb-6">
                Please go back and process your CV first.
              </p>
              <Button onClick={() => setCurrentStep(2)} variant="outline">
                Go Back
              </Button>
            </div>
          );
        }

        return (
          <div className="space-y-6">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold mb-2">Review Your 360° Profile</h2>
              <p className="text-muted-foreground">
                Please review and verify the extracted information
              </p>
            </div>
            
            <div className="grid gap-6">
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
                    <Input id="fullName" value={processedData.personal?.fullName || ''} />
                  </div>
                  <div>
                    <Label htmlFor="email">Email *</Label>
                    <Input id="email" value={processedData.personal?.email || ''} />
                  </div>
                  <div>
                    <Label htmlFor="phone">Phone *</Label>
                    <Input id="phone" value={processedData.personal?.phone || ''} />
                  </div>
                  <div>
                    <Label htmlFor="nationality">Nationality *</Label>
                    <Input id="nationality" value={processedData.personal?.nationality || ''} />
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
                <CardContent className="grid md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="jobTitle">Desired Job Title *</Label>
                    <Input id="jobTitle" value={processedData.employment?.desiredJobTitle || processedData.employment?.currentJobTitle || ''} />
                  </div>
                  <div>
                    <Label htmlFor="summary">Professional Summary</Label>
                    <Textarea id="summary" value={processedData.summary || ''} rows={3} />
                  </div>
                </CardContent>
              </Card>

              {/* Education */}
              {processedData.education && processedData.education.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <GraduationCap className="h-5 w-5 mr-2" />
                      Education
                      <Badge variant="secondary" className="ml-auto">From CV</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {processedData.education.map((edu, index) => (
                        <div key={index} className="p-3 border rounded-lg">
                          <div className="font-medium">{edu.degree}</div>
                          <div className="text-sm text-muted-foreground">{edu.institution}</div>
                          {edu.graduationYear && (
                            <div className="text-sm text-muted-foreground">Graduated: {edu.graduationYear}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Skills */}
              {processedData.skills && processedData.skills.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <Briefcase className="h-5 w-5 mr-2" />
                      Skills & Expertise
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {processedData.skills.map((skill, index) => (
                        <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <span className="font-medium">{skill.name}</span>
                            <Badge variant="outline" className="ml-2 text-xs">
                              {skill.category}
                            </Badge>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="text-sm text-muted-foreground">Level {skill.level}/5</span>
                            <div className="w-20 h-2 bg-muted rounded-full">
                              <div 
                                className="h-full bg-primary rounded-full"
                                style={{ width: `${(skill.level / 5) * 100}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Experience */}
              {processedData.employment?.experience && processedData.employment.experience.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <Building className="h-5 w-5 mr-2" />
                      Work Experience
                      <Badge variant="secondary" className="ml-auto">From CV</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {processedData.employment.experience.map((exp, index) => (
                        <div key={index} className="p-3 border rounded-lg">
                          <div className="font-medium">{exp.position}</div>
                          <div className="text-sm text-muted-foreground">{exp.company}</div>
                          <div className="text-sm text-muted-foreground">{exp.startDate} - {exp.endDate}</div>
                          {exp.responsibilities && exp.responsibilities.length > 0 && (
                            <ul className="list-disc list-inside text-sm mt-2 space-y-1">
                              {exp.responsibilities.slice(0, 3).map((resp, respIndex) => (
                                <li key={respIndex} className="text-muted-foreground">{resp}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="flex justify-between pt-6">
              <Button variant="outline" onClick={() => setCurrentStep(2)}>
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
                {processingStatus || "Processing CV..."}
              </div>
              {isProcessing && (
                <>
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Clock className="h-4 w-4 mr-2" />
                    Analyzing document with AI...
                  </div>
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Clock className="h-4 w-4 mr-2" />
                    Extracting skills and experience...
                  </div>
                </>
              )}
            </div>
            
            <div className="mt-8">
              <Progress value={isProcessing ? 65 : 100} className="w-full max-w-md mx-auto" />
              <p className="text-sm text-muted-foreground mt-2">
                {isProcessing ? "This usually takes 30-60 seconds" : "Processing complete!"}
              </p>
            </div>

            <div className="flex justify-center pt-6">
              <Button 
                variant="outline" 
                onClick={() => {
                  resetProcessing();
                  setCurrentStep(2);
                }}
                disabled={isProcessing}
              >
                {isProcessing ? "Processing..." : "Cancel Processing"}
              </Button>
            </div>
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