import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Save, Edit2, User, FileText, Building, GraduationCap, Briefcase, Phone, Mail, MapPin, Upload, Database, FolderOpen } from "lucide-react";
import { SourcesPanel } from "@/components/SourcesPanel";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { EmployeeResult, Profile } from "@/types/database";

const MyProfile = () => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [result, setResult] = useState<EmployeeResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Record<string, any>>({});
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      loadProfileData();
    }
  }, [user]);

  // Reload when the assistant changes a field
  useEffect(() => {
    const onChange = () => { if (user) loadProfileData(); };
    window.addEventListener('profileDataChanged', onChange);
    return () => window.removeEventListener('profileDataChanged', onChange);
  }, [user]);

  const loadProfileData = async () => {
    try {
      setIsLoading(true);

      // Load profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user!.id)
        .single();

      if (profileError && profileError.code !== 'PGRST116') {
        throw profileError;
      }

      setProfile(profileData as Profile);

      // Load employee results
      const { data: resultData, error: resultError } = await supabase
        .from('employee_results')
        .select('*')
        .eq('user_id', user!.id)
        .single();

      if (resultError && resultError.code !== 'PGRST116') {
        throw resultError;
      }

      setResult(resultData as EmployeeResult);

      if (resultData?.structured_data) {
        setEditData(resultData.structured_data as Record<string, any>);
      }
    } catch (error: any) {
      console.error('Error loading profile:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to load profile data",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      if (!result) return;

      const { error } = await supabase
        .from('employee_results')
        .update({
          structured_data: editData,
          updated_at: new Date().toISOString()
        })
        .eq('id', result.id);

      if (error) throw error;

      setResult({ ...result, structured_data: editData });
      setIsEditing(false);

      toast({
        title: "Success",
        description: "Profile updated successfully",
      });
    } catch (error: any) {
      console.error('Error saving profile:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to save profile",
        variant: "destructive",
      });
    }
  };

  const updateField = (section: string, field: string, value: string) => {
    setEditData(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  const renderField = (section: string, field: string, label: string, icon?: React.ReactNode) => {
    const value = editData?.[section]?.[field] || '';

    return (
      <div className="space-y-1">
        <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
          {icon}
          {label}
        </Label>
        {isEditing ? (
          <Input
            value={value}
            onChange={(e) => updateField(section, field, e.target.value)}
            placeholder={`Enter ${label.toLowerCase()}`}
          />
        ) : (
          <div className="text-sm p-2 bg-muted/20 rounded border min-h-[36px] flex items-center">
            {value || <span className="text-muted-foreground italic">Not provided</span>}
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const hasData = result?.structured_data && Object.keys(result.structured_data).length > 0;

  return (
    <div className="min-h-screen bg-secondary/20 py-8">
      <div className="container mx-auto px-4 max-w-4xl space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold">My Profile</h1>
            <p className="text-muted-foreground">
              View and manage your employee information
            </p>
          </div>
          <div className="flex items-center gap-3">
            {hasData && (
              isEditing ? (
                <div className="flex gap-2">
                  <Button onClick={handleSave} className="bg-gradient-primary">
                    <Save className="h-4 w-4 mr-2" />
                    Save Changes
                  </Button>
                  <Button variant="outline" onClick={() => setIsEditing(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button onClick={() => setIsEditing(true)} variant="outline">
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit Profile
                </Button>
              )
            )}
          </div>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          <Badge variant={result?.processing_status === 'completed' ? 'default' : 'secondary'}>
            {result?.processing_status || 'Not Started'}
          </Badge>
          {profile?.username && (
            <Badge variant="outline">@{profile.username}</Badge>
          )}
        </div>

        {!hasData ? (
          /* No Data State */
          <Card className="text-center py-12">
            <CardContent className="space-y-4">
              <div className="mx-auto h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                <User className="h-8 w-8 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-semibold">Complete Your Profile</h2>
                <p className="text-muted-foreground mt-2">
                  Upload your CV or connect your LinkedIn to populate your profile
                </p>
              </div>
              <Button 
                onClick={() => navigate('/employee/intake')} 
                className="bg-gradient-primary"
              >
                <Upload className="h-4 w-4 mr-2" />
                Start Intake Process
              </Button>
            </CardContent>
          </Card>
        ) : (
          /* Profile Tabs */
          <Tabs defaultValue="identity" className="space-y-6">
            <TabsList className="grid grid-cols-6 w-full">
              <TabsTrigger value="identity" className="flex items-center gap-1">
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">Identity</span>
              </TabsTrigger>
              <TabsTrigger value="employment" className="flex items-center gap-1">
                <Briefcase className="h-4 w-4" />
                <span className="hidden sm:inline">Employment</span>
              </TabsTrigger>
              <TabsTrigger value="education" className="flex items-center gap-1">
                <GraduationCap className="h-4 w-4" />
                <span className="hidden sm:inline">Education</span>
              </TabsTrigger>
              <TabsTrigger value="skills" className="flex items-center gap-1">
                <FileText className="h-4 w-4" />
                <span className="hidden sm:inline">Skills</span>
              </TabsTrigger>
              <TabsTrigger value="sources" className="flex items-center gap-1">
                <Database className="h-4 w-4" />
                <span className="hidden sm:inline">Sources</span>
              </TabsTrigger>
              <TabsTrigger value="documents" className="flex items-center gap-1">
                <FolderOpen className="h-4 w-4" />
                <span className="hidden sm:inline">Documents</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="identity">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <User className="h-5 w-5" />
                    Identity & Contact
                  </CardTitle>
                  <CardDescription>Your personal information and contact details</CardDescription>
                </CardHeader>
                <CardContent className="grid md:grid-cols-2 gap-4">
                  {renderField('Identity & Contact', 'Full legal name', 'Full Legal Name')}
                  {renderField('Identity & Contact', 'Preferred name', 'Preferred Name')}
                  {renderField('Identity & Contact', 'Date of birth', 'Date of Birth')}
                  {renderField('Identity & Contact', 'Nationality', 'Nationality')}
                  {renderField('Identity & Contact', 'Phone', 'Phone', <Phone className="h-3 w-3" />)}
                  <div className="space-y-1">
                    <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      Email
                    </Label>
                    <div className="text-sm p-2 bg-muted/20 rounded border min-h-[36px] flex items-center">
                      {user?.email || <span className="text-muted-foreground italic">Not provided</span>}
                    </div>
                  </div>
                  {renderField('Identity & Contact', 'Address.City', 'City', <MapPin className="h-3 w-3" />)}
                  {renderField('Identity & Contact', 'Address.Country', 'Country')}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="employment">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Briefcase className="h-5 w-5" />
                    Employment
                  </CardTitle>
                  <CardDescription>Your current role and work details</CardDescription>
                </CardHeader>
                <CardContent className="grid md:grid-cols-2 gap-4">
                  {renderField('Role & Employment', 'Current job title', 'Job Title')}
                  {renderField('Role & Employment', 'Department', 'Department')}
                  {renderField('Role & Employment', 'Reports to', 'Reports To')}
                  {renderField('Role & Employment', 'Employment type', 'Employment Type')}
                  {renderField('Role & Employment', 'Start date', 'Start Date')}
                  {renderField('Role & Employment', 'Work location', 'Work Location')}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="education">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <GraduationCap className="h-5 w-5" />
                    Education & Credentials
                  </CardTitle>
                  <CardDescription>Your educational background and certifications</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Degrees */}
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Degrees</Label>
                    <div className="mt-2 space-y-3">
                      {(() => {
                        const degrees = editData?.['Education & Credentials']?.['Degrees'] || editData?.['Education & Certifications']?.['Degrees'];
                        if (Array.isArray(degrees) && degrees.length > 0) {
                          return degrees.map((degree: any, i: number) => (
                            <div key={i} className="p-3 border rounded-lg bg-muted/20">
                              <div className="font-medium">{degree.Level || degree.Degree || 'Degree'}</div>
                              <div className="text-sm text-muted-foreground">{degree.Major || degree['Field of Study'] || ''}</div>
                              <div className="text-sm">{degree.Institution || degree.University || ''}</div>
                              <div className="text-xs text-muted-foreground mt-1 flex gap-3">
                                {degree['Graduation Year'] && <span>Graduated: {degree['Graduation Year']}</span>}
                                {degree.GPA && <span>GPA: {degree.GPA}</span>}
                              </div>
                            </div>
                          ));
                        }
                        return <span className="text-sm text-muted-foreground italic">No degrees listed</span>;
                      })()}
                    </div>
                  </div>
                  
                  {/* Certifications */}
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Certifications</Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(() => {
                        const certs = editData?.['Education & Credentials']?.['Certifications'] || editData?.['Education & Certifications']?.['Certifications'];
                        if (Array.isArray(certs) && certs.length > 0) {
                          return certs.map((cert: any, i: number) => (
                            <Badge key={i} variant="secondary" className="py-1">
                              {typeof cert === 'object' ? cert.Name || cert.name : cert}
                            </Badge>
                          ));
                        }
                        return <span className="text-sm text-muted-foreground italic">No certifications listed</span>;
                      })()}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="skills">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Skills & Expertise
                  </CardTitle>
                  <CardDescription>Your professional skills and competencies</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <Label className="text-xs font-medium text-muted-foreground">Technical Skills</Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(() => {
                          const techSkills = editData?.['Skills & Tools']?.['Technical skills'] || editData?.['Skills & Expertise']?.['Technical skills'];
                          if (Array.isArray(techSkills)) {
                            return techSkills.map((skill: any, i: number) => (
                              <Badge key={i} variant="secondary">
                                {typeof skill === 'object' ? (skill.Skill || skill.name || skill.Name || JSON.stringify(skill)) : skill}
                              </Badge>
                            ));
                          } else if (typeof techSkills === 'string') {
                            return techSkills.split(',').map((skill: string, i: number) => (
                              <Badge key={i} variant="secondary">{skill.trim()}</Badge>
                            ));
                          }
                          return <span className="text-sm text-muted-foreground italic">No skills listed</span>;
                        })()}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-muted-foreground">Business/Soft Skills</Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(() => {
                          const softSkills = editData?.['Skills & Tools']?.['Business/Soft skills'] || editData?.['Skills & Expertise']?.['Languages'];
                          if (Array.isArray(softSkills)) {
                            return softSkills.map((skill: string, i: number) => (
                              <Badge key={i} variant="outline">{skill}</Badge>
                            ));
                          } else if (typeof softSkills === 'string') {
                            return softSkills.split(',').map((skill: string, i: number) => (
                              <Badge key={i} variant="outline">{skill.trim()}</Badge>
                            ));
                          }
                          return <span className="text-sm text-muted-foreground italic">No soft skills listed</span>;
                        })()}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-muted-foreground">Tools Used</Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(() => {
                          const tools = editData?.['Skills & Tools']?.['Tools used'];
                          if (Array.isArray(tools)) {
                            return tools.map((tool: string, i: number) => (
                              <Badge key={i} variant="secondary" className="bg-primary/10">{tool}</Badge>
                            ));
                          }
                          return <span className="text-sm text-muted-foreground italic">No tools listed</span>;
                        })()}
                      </div>
                    </div>
                    {renderField('Education & Certifications', 'Certifications', 'Certifications')}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="sources">
              {user?.id && <SourcesPanel userId={user.id} />}
            </TabsContent>

            <TabsContent value="documents">
              {user?.id && <DocumentsPanel userId={user.id} canDelete />}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
};

export default MyProfile;
