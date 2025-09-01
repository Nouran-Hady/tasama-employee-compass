import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Upload, 
  FileText, 
  User, 
  Briefcase, 
  GraduationCap, 
  Award,
  CheckCircle,
  Clock,
  AlertCircle,
  Loader2,
  X,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Linkedin
} from "lucide-react";
import { useCVProcessing } from "@/hooks/useCVProcessing";
import { useLinkedInAuth } from "@/hooks/useLinkedInAuth";

const EmployeeIntake = () => {
  const { processCV, isProcessing, processingStatus, processedData, resetProcessing } = useCVProcessing();
  const { isConnecting, isConnected, linkedInProfile, connectLinkedIn, disconnectLinkedIn } = useLinkedInAuth();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [nationalIdFile, setNationalIdFile] = useState<File | null>(null);
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const cvInputRef = useRef<HTMLInputElement>(null);
  const nationalIdInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (type: 'cv' | 'nationalId', file: File) => {
    // Validate file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      alert('File size must be less than 10MB');
      return;
    }

    // Validate file type for CV
    if (type === 'cv') {
      const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      if (!allowedTypes.includes(file.type)) {
        alert('Please upload a PDF or Word document for your CV');
        return;
      }
      setCvFile(file);
    }

    // Validate file type for National ID
    if (type === 'nationalId') {
      const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf', 'image/jpg'];
      if (!allowedTypes.includes(file.type)) {
        alert('Please upload a JPEG, PNG, or PDF file for your National ID');
        return;
      }
      setNationalIdFile(file);
    }
  };

  const handleFileChange = (type: 'cv' | 'nationalId') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileUpload(type, file);
    }
  };

  const removeFile = (type: 'cv' | 'nationalId') => {
    if (type === 'cv') {
      setCvFile(null);
      if (cvInputRef.current) {
        cvInputRef.current.value = '';
      }
    } else {
      setNationalIdFile(null);
      if (nationalIdInputRef.current) {
        nationalIdInputRef.current.value = '';
      }
    }
  };

  const getProgressValue = () => {
    switch (currentStep) {
      case 1: return 20;
      case 2: return 40;
      case 3: return isProcessing ? 70 : 90;
      case 4: return 100;
      default: return 0;
    }
  };

  const canProceedToStep2 = () => {
    return cvFile !== null;
  };

  const canStartProcessing = () => {
    return cvFile !== null;
  };

  const handleStartProcessing = () => {
    if (!cvFile) return;
    
    setCurrentStep(3);
    processCV(
      cvFile, 
      nationalIdFile || undefined, 
      linkedinUrl || undefined,
      linkedInProfile || undefined
    );
  };

  useEffect(() => {
    if (processedData && !isProcessing) {
      setCurrentStep(4);
    }
  }, [processedData, isProcessing]);

  const formatSkillLevel = (level: number) => {
    const labels = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Expert'];
    return labels[level - 1] || 'Unknown';
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-foreground">Document Upload</h2>
              <p className="text-muted-foreground">
                Upload your CV and optional National ID for profile creation
              </p>
            </div>

            {/* CV Upload */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Curriculum Vitae (CV)
                </CardTitle>
                <CardDescription>
                  Upload your CV in PDF or Word format (Required)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!cvFile ? (
                  <div 
                    className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer"
                    onClick={() => cvInputRef.current?.click()}
                  >
                    <Upload className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground mb-2">
                      Click to upload or drag and drop
                    </p>
                    <p className="text-xs text-muted-foreground">
                      PDF, DOC, DOCX up to 10MB
                    </p>
                    <input
                      ref={cvInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx"
                      onChange={handleFileChange('cv')}
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-4 bg-gradient-primary/10 rounded-lg border border-primary/20">
                    <div className="flex items-center gap-3">
                      <FileText className="h-8 w-8 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">{cvFile.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(cvFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFile('cv')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* National ID Upload */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  National ID
                </CardTitle>
                <CardDescription>
                  Upload your National ID for verification (Optional)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!nationalIdFile ? (
                  <div 
                    className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer"
                    onClick={() => nationalIdInputRef.current?.click()}
                  >
                    <Upload className="h-8 w-8 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground mb-2">
                      Click to upload or drag and drop
                    </p>
                    <p className="text-xs text-muted-foreground">
                      JPG, PNG, PDF up to 10MB
                    </p>
                    <input
                      ref={nationalIdInputRef}
                      type="file"
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={handleFileChange('nationalId')}
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-4 bg-gradient-primary/10 rounded-lg border border-primary/20">
                    <div className="flex items-center gap-3">
                      <User className="h-8 w-8 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">{nationalIdFile.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(nationalIdFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFile('nationalId')}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button 
                onClick={() => setCurrentStep(2)}
                disabled={!canProceedToStep2()}
                className="min-w-32"
              >
                Next Step
                <ChevronRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-foreground">LinkedIn Integration</h2>
              <p className="text-muted-foreground">
                Connect your LinkedIn to enhance your profile with professional data
              </p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Linkedin className="h-5 w-5 text-[#0077B5]" />
                  LinkedIn Profile
                </CardTitle>
                <CardDescription>
                  Connect your LinkedIn to enhance your profile with professional data
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {isConnected && linkedInProfile ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-gradient-primary/10 rounded-lg border border-primary/20">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-success/20 rounded-full flex items-center justify-center">
                          <CheckCircle className="h-5 w-5 text-success" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">LinkedIn Connected</p>
                          <p className="text-sm text-muted-foreground">
                            Profile data will be merged with your CV
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={disconnectLinkedIn}
                      >
                        Disconnect
                      </Button>
                    </div>
                    <Badge variant="secondary" className="w-fit">
                      <Award className="h-3 w-3 mr-1" />
                      Enhanced Profile
                    </Badge>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="linkedin">LinkedIn Profile URL (Optional)</Label>
                      <Input
                        id="linkedin"
                        type="url"
                        placeholder="https://linkedin.com/in/your-profile"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                      />
                    </div>
                    <Button 
                      variant="outline" 
                      className="w-full border-[#0077B5]/20 hover:bg-[#0077B5]/5"
                      onClick={connectLinkedIn}
                      disabled={isConnecting}
                    >
                      {isConnecting ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Linkedin className="h-4 w-4 mr-2 text-[#0077B5]" />
                      )}
                      Connect LinkedIn Account
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-between">
              <Button 
                variant="outline"
                onClick={() => setCurrentStep(1)}
              >
                <ChevronLeft className="h-4 w-4 mr-2" />
                Previous
              </Button>
              <Button 
                onClick={handleStartProcessing}
                disabled={!canStartProcessing()}
                className="min-w-32"
              >
                Start Processing
                <ChevronRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-foreground">AI Processing</h2>
              <p className="text-muted-foreground">
                Our AI is analyzing your documents and creating your profile
              </p>
            </div>

            <Card>
              <CardContent className="pt-6">
                <div className="flex flex-col items-center space-y-4">
                  {isProcessing ? (
                    <Loader2 className="h-16 w-16 animate-spin text-primary" />
                  ) : processedData ? (
                    <CheckCircle className="h-16 w-16 text-success" />
                  ) : (
                    <AlertCircle className="h-16 w-16 text-destructive" />
                  )}
                  
                  <div className="text-center space-y-2">
                    <p className="font-medium text-foreground">
                      {processingStatus || 'Processing...'}
                    </p>
                    {isProcessing && (
                      <p className="text-sm text-muted-foreground">
                        This may take a few moments. Please don't close this page.
                      </p>
                    )}
                  </div>

                  {isProcessing && (
                    <div className="w-full max-w-md">
                      <Progress value={75} className="h-2" />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {!isProcessing && processedData && (
              <div className="text-center">
                <Button onClick={() => setCurrentStep(4)}>
                  View Results
                  <ChevronRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            )}
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-foreground">Profile Review</h2>
              <p className="text-muted-foreground">
                Review the extracted information from your documents
              </p>
            </div>

            {processedData && (
              <div className="space-y-6">
                {/* Personal Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="h-5 w-5" />
                      Personal Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">Full Name</Label>
                        <p className="text-foreground">{processedData.personal?.fullName || 'Not provided'}</p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">Email</Label>
                        <p className="text-foreground">{processedData.personal?.email || 'Not provided'}</p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">Phone</Label>
                        <p className="text-foreground">{processedData.personal?.phone || 'Not provided'}</p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">Nationality</Label>
                        <p className="text-foreground">{processedData.personal?.nationality || 'Not provided'}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Employment History */}
                {processedData.employment?.experience && processedData.employment.experience.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Briefcase className="h-5 w-5" />
                        Employment History
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {processedData.employment.experience.map((job, index) => (
                          <div key={index} className="border-l-2 border-primary/20 pl-4 space-y-2">
                            <div className="flex items-center gap-2">
                              <h4 className="font-medium text-foreground">{job.position}</h4>
                              <Badge variant="secondary">{job.company}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {job.startDate} - {job.endDate}
                            </p>
                            {job.responsibilities && job.responsibilities.length > 0 && (
                              <ul className="text-sm text-muted-foreground space-y-1 ml-4">
                                {job.responsibilities.map((resp, idx) => (
                                  <li key={idx} className="list-disc">{resp}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Education */}
                {processedData.education && processedData.education.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <GraduationCap className="h-5 w-5" />
                        Education
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {processedData.education.map((edu, index) => (
                          <div key={index} className="space-y-1">
                            <h4 className="font-medium text-foreground">{edu.degree}</h4>
                            <p className="text-sm text-muted-foreground">{edu.institution}</p>
                            <div className="flex gap-4 text-xs text-muted-foreground">
                              {edu.graduationYear && <span>Graduated: {edu.graduationYear}</span>}
                              {edu.field && <span>Field: {edu.field}</span>}
                            </div>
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
                      <CardTitle className="flex items-center gap-2">
                        <Award className="h-5 w-5" />
                        Skills
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {processedData.skills.map((skill, index) => (
                          <div key={index} className="flex items-center justify-between">
                            <div className="space-y-1">
                              <p className="font-medium text-foreground">{skill.name}</p>
                              <p className="text-xs text-muted-foreground">{skill.category}</p>
                            </div>
                            <Badge variant="outline">
                              {formatSkillLevel(skill.level)}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Summary */}
                {processedData.summary && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Professional Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground leading-relaxed">
                        {processedData.summary}
                      </p>
                    </CardContent>
                  </Card>
                )}

                <div className="flex justify-center">
                  <Button size="lg" onClick={() => {
                    resetProcessing();
                    setCurrentStep(1);
                    setCvFile(null);
                    setNationalIdFile(null);
                    setLinkedinUrl("");
                  }}>
                    Process Another CV
                  </Button>
                </div>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold bg-gradient-primary bg-clip-text text-transparent mb-4">
              Employee Onboarding
            </h1>
            <p className="text-lg text-muted-foreground">
              Complete your profile setup with AI-powered document processing
            </p>
          </div>

          {/* Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-muted-foreground">Progress</span>
              <span className="text-sm font-medium text-muted-foreground">{getProgressValue()}%</span>
            </div>
            <Progress value={getProgressValue()} className="h-2" />
          </div>

          {/* Step Indicators */}
          <div className="flex items-center justify-center mb-8">
            <div className="flex items-center space-x-4">
              {[1, 2, 3, 4].map((step) => (
                <div key={step} className="flex items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                      currentStep >= step
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {currentStep > step ? (
                      <CheckCircle className="h-4 w-4" />
                    ) : (
                      step
                    )}
                  </div>
                  {step < 4 && (
                    <div
                      className={`w-12 h-0.5 ml-2 transition-colors ${
                        currentStep > step ? 'bg-primary' : 'bg-muted'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Step Content */}
          <div className="bg-card/50 backdrop-blur-sm rounded-lg shadow-card border p-8">
            {renderStepContent()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeIntake;