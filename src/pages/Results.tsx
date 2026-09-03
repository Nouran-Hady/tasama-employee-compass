import { useState, useEffect } from "react";
import { calculateAge } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Save, Eye, Edit2, Users, User, Shield, FileText, Building, GraduationCap, Briefcase, Phone, Mail, MapPin, Calendar, Clock, Heart, Lock, DollarSign, Linkedin, Github, Download } from "lucide-react";
import { ExcelExport } from "@/components/ExcelExport";
import { useNavigate } from "react-router-dom";
import type { EmployeeResult, Profile, UserRole, AppRole, EmployeeResultWithProfile } from "@/types/database";
// VoiceAssistant replaced by global ChatAssistant

const Results = () => {
  const [results, setResults] = useState<EmployeeResultWithProfile[]>([]);
  const [userRole, setUserRole] = useState<AppRole>('employee');
  const [isLoading, setIsLoading] = useState(true);
  const [editingMode, setEditingMode] = useState<{ [key: string]: boolean }>({});
  const [editData, setEditData] = useState<any>({});
  const [selectedEmployee, setSelectedEmployee] = useState<string>('all');
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    checkAuthAndLoadData();
    
    // Listen for chat assistant edit events
    const handleChatEdit = (event: CustomEvent) => {
      const { section, field, value, message } = event.detail;
      console.log('Chat edit received:', { section, field, value });
      
      // Find the current user's result if not admin, or the selected employee if admin
      let targetResult = results.find(r => r.user_id === selectedEmployee) || results[0];
      
      if (!targetResult) {
        toast({
          title: "Error",
          description: "No employee data found to edit.",
          variant: "destructive",
        });
        return;
      }
      
      // Apply the edit directly to the database
      applyChatEdit(targetResult.id, section, field, value);
    };
    
    window.addEventListener('chatAssistantEdit', handleChatEdit as EventListener);
    
    return () => {
      window.removeEventListener('chatAssistantEdit', handleChatEdit as EventListener);
    };
  }, [results, selectedEmployee]);

  const checkAuthAndLoadData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      // Check for any pending/unsaved data that needs to be recovered
      const unsavedData = sessionStorage.getItem('unsavedData');
      if (unsavedData) {
        try {
          const parsedData = JSON.parse(unsavedData);
          toast({
            title: "Unsaved Data Found",
            description: "We found some unsaved changes. Would you like to recover them?",
            action: (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const { error } = await supabase
                      .from('employee_results' as any)
                      .upsert(parsedData as Partial<EmployeeResult>, { onConflict: 'user_id' });
                    
                    if (!error) {
                      sessionStorage.removeItem('unsavedData');
                      toast({
                        title: "Data Recovered",
                        description: "Your data has been successfully recovered and saved.",
                      });
                      // Reload the data
                      checkAuthAndLoadData();
                    }
                  } catch (err) {
                    console.error('Failed to recover data:', err);
                  }
                }}
              >
                Recover
              </Button>
            ),
          });
        } catch (err) {
          console.error('Failed to parse unsaved data:', err);
          sessionStorage.removeItem('unsavedData');
        }
      }

      // Check user role
      const { data: roleData } = await supabase
        .from('user_roles' as any)
        .select('role')
        .eq('user_id', session.user.id)
        .single() as { data: Pick<UserRole, 'role'> | null; error: any };

      if (roleData) {
        setUserRole(roleData.role as AppRole);
      }

      // Load results based on role
      let query = supabase.from('employee_results' as any).select('*');
      
      if (roleData?.role !== 'admin') {
        query = query.eq('user_id', session.user.id);
      }

      const { data: resultsData, error } = await query.order('created_at', { ascending: false }) as { 
        data: EmployeeResult[] | null; 
        error: any 
      };

      if (error) {
        throw error;
      }

      // Load profile data for usernames
      const userIds = resultsData?.map((r: EmployeeResult) => r.user_id) || [];
      const { data: profilesData } = await supabase
        .from('profiles' as any)
        .select('user_id, username')
        .in('user_id', userIds) as { data: Pick<Profile, 'user_id' | 'username'>[] | null; error: any };

      // Merge results with profile data
      const resultsWithProfiles: EmployeeResultWithProfile[] = resultsData?.map((result: EmployeeResult) => ({
        ...result,
        structured_data: result.structured_data as Record<string, any> | null,
        profiles: profilesData?.find((p) => p.user_id === result.user_id) || null
      })) || [];

      setResults(resultsWithProfiles);
    } catch (error: any) {
      console.error('Error loading data:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to load data",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleEdit = (resultId: string, section: string) => {
    const result = results.find(r => r.id === resultId);
    if (result) {
      setEditingMode(prev => ({ ...prev, [`${resultId}-${section}`]: true }));
      setEditData(prev => ({ ...prev, [`${resultId}-${section}`]: result.structured_data }));
    }
  };

  const deepMerge = (target: any, source: any): any => {
    const result = { ...target };
    
    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = deepMerge(result[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    
    return result;
  };

  const handleSave = async (resultId: string, section: string) => {
    try {
      const result = results.find(r => r.id === resultId);
      if (!result) return;

      const editChanges = editData[`${resultId}-${section}`];
      if (!editChanges) return;

      // Deep merge the changes with existing structured data
      const updatedData = deepMerge(result.structured_data, editChanges);

      console.log('Saving updated data:', { resultId, section, updatedData });

      const { error } = await supabase
        .from('employee_results' as any)
        .update({ 
          structured_data: updatedData,
          updated_at: new Date().toISOString()
        } as Partial<EmployeeResult>)
        .eq('id', resultId);

      if (error) {
        throw error;
      }

      // Update local state
      setResults(prev => prev.map(r => 
        r.id === resultId 
          ? { ...r, structured_data: updatedData, updated_at: new Date().toISOString() }
          : r
      ));

      // Clear edit mode and edit data
      setEditingMode(prev => ({ ...prev, [`${resultId}-${section}`]: false }));
      setEditData(prev => ({ ...prev, [`${resultId}-${section}`]: undefined }));
      
      toast({
        title: "Success",
        description: "Data updated successfully",
      });
    } catch (error: any) {
      console.error('Error updating data:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update data",
        variant: "destructive",
      });
    }
  };

  const handleCancel = (resultId: string, section: string) => {
    setEditingMode(prev => ({ ...prev, [`${resultId}-${section}`]: false }));
    setEditData(prev => ({ ...prev, [`${resultId}-${section}`]: undefined }));
  };

  const applyChatEdit = async (resultId: string, section: string, field: string, value: any) => {
    try {
      const result = results.find(r => r.id === resultId);
      if (!result) {
        console.error('Result not found for ID:', resultId);
        return;
      }
      
      // Create the update path based on section and field
      const updateData = { ...result.structured_data };
      
      console.log('Chat edit attempt:', { resultId, section, field, value });
      console.log('Current data structure:', updateData);
      
      // Ensure section exists
      if (!updateData[section]) {
        updateData[section] = {};
        console.log(`Created section: ${section}`);
      }
      
      // Handle nested updates based on field name (like Email.Work, Address.City)
      if (field.includes('.')) {
        const parts = field.split('.');
        let target = updateData[section];
        
        // Navigate to the nested object (e.g., Email, Address)
        for (let i = 0; i < parts.length - 1; i++) {
          if (!target[parts[i]]) {
            target[parts[i]] = {};
            console.log(`Created nested object: ${parts[i]}`);
          }
          target = target[parts[i]];
        }
        
        // Set the final value (e.g., Work, City)
        const finalKey = parts[parts.length - 1];
        target[finalKey] = value;
        console.log(`Updated nested field: ${field} = ${value}`);
      } else {
        // Simple field update within section
        updateData[section][field] = value;
        console.log(`Updated field: ${section}.${field} = ${value}`);
      }

      console.log('Final update data:', updateData);

      const { error } = await supabase
        .from('employee_results' as any)
        .update({ 
          structured_data: updateData,
          updated_at: new Date().toISOString()
        } as Partial<EmployeeResult>)
        .eq('id', resultId);

      if (error) {
        throw error;
      }

      // Update local state
      setResults(prev => prev.map(r => 
        r.id === resultId 
          ? { ...r, structured_data: updateData, updated_at: new Date().toISOString() }
          : r
      ));
      
      toast({
        title: "Success",
        description: `Updated ${field} successfully via chat`,
      });
    } catch (error: any) {
      console.error('Error applying chat edit:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to apply edit from chat",
        variant: "destructive",
      });
    }
  };

  const updateEditData = (resultId: string, section: string, path: string, value: any) => {
    const key = `${resultId}-${section}`;
    setEditData(prev => {
      const current = prev[key] || {};
      const pathParts = path.split('.');
      let target = current;
      
      for (let i = 0; i < pathParts.length - 1; i++) {
        if (!target[pathParts[i]]) {
          target[pathParts[i]] = {};
        }
        target = target[pathParts[i]];
      }
      
      target[pathParts[pathParts.length - 1]] = value;
      
      return { ...prev, [key]: current };
    });
  };

  const renderEditableField = (
    resultId: string, 
    section: string, 
    label: string, 
    path: string, 
    value: any, 
    type: 'input' | 'textarea' | 'date' | 'email' | 'tel' = 'input'
  ) => {
    const isEditing = editingMode[`${resultId}-${section}`];
    const editValue = editData[`${resultId}-${section}`] || {};
    
    const getValue = (obj: any, path: string) => {
      return path.split('.').reduce((o, p) => o?.[p], obj) || '';
    };

    const currentValue = isEditing ? getValue(editValue, path) : value;

    return (
      <div className="space-y-1">
        <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
        {isEditing ? (
          type === 'textarea' ? (
            <Textarea
              value={currentValue}
              onChange={(e) => updateEditData(resultId, section, path, e.target.value)}
              className="min-h-[60px]"
            />
          ) : (
            <Input
              type={type}
              value={currentValue}
              onChange={(e) => updateEditData(resultId, section, path, e.target.value)}
            />
          )
        ) : (
          <div className="text-sm p-2 bg-muted/20 rounded border min-h-[36px] flex items-center">
            {currentValue || <span className="text-muted-foreground italic">Not provided</span>}
          </div>
        )}
      </div>
    );
  };

  const renderSection = (result: EmployeeResultWithProfile, sectionKey: string, sectionData: any, icon: any, title: string) => {
    const isEditing = editingMode[`${result.id}-${sectionKey}`];
    
    return (
      <Card key={sectionKey}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center text-lg">
              {icon}
              {title}
            </CardTitle>
            <div className="flex items-center space-x-2">
              {userRole === 'admin' && (
                <Badge variant="outline" className="text-xs">
                  Admin View
                </Badge>
              )}
              {isEditing ? (
                <div className="flex space-x-1">
                  <Button
                    size="sm"
                    onClick={() => handleSave(result.id, sectionKey)}
                    className="bg-success hover:bg-success/90"
                  >
                    <Save className="h-3 w-3 mr-1" />
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCancel(result.id, sectionKey)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleEdit(result.id, sectionKey)}
                >
                  <Edit2 className="h-3 w-3 mr-1" />
                  Edit
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {sectionKey === 'Identity & Contact' && (
            <div className="grid md:grid-cols-2 gap-4">
              {renderEditableField(result.id, sectionKey, 'System Username', 'username', result.profiles?.username || sectionData?.['username'])}
              {renderEditableField(result.id, sectionKey, 'LinkedIn Username', 'linkedin_username', sectionData?.['linkedin_username'])}
              {renderEditableField(result.id, sectionKey, 'National ID Name', 'national_id_name', sectionData?.['national_id_name'])}
              {renderEditableField(result.id, sectionKey, 'CV Name', 'cv_name', sectionData?.['cv_name'])}
              {renderEditableField(result.id, sectionKey, 'Full Legal Name', 'Full legal name', sectionData?.['Full legal name'])}
              {renderEditableField(result.id, sectionKey, 'Preferred Name', 'Preferred name', sectionData?.['Preferred name'])}
              {renderEditableField(result.id, sectionKey, 'Date of Birth', 'Date of birth', sectionData?.['Date of birth'], 'date')}
              {renderEditableField(result.id, sectionKey, 'Age', 'Age', calculateAge(sectionData?.['Date of birth']) || sectionData?.['Age'])}
              {renderEditableField(result.id, sectionKey, 'Nationality', 'Nationality', sectionData?.['Nationality'])}
              {renderEditableField(result.id, sectionKey, 'National ID', 'National ID number & issuer', sectionData?.['National ID number & issuer'])}
              {renderEditableField(result.id, sectionKey, 'Passport', 'Passport number & expiry', sectionData?.['Passport number & expiry'])}
              {renderEditableField(result.id, sectionKey, 'Work Email', 'Email.Work', sectionData?.['Email']?.['Work'], 'email')}
              {renderEditableField(result.id, sectionKey, 'Personal Email', 'Email.Personal', sectionData?.['Email']?.['Personal'], 'email')}
              {renderEditableField(result.id, sectionKey, 'Phone', 'Phone', sectionData?.['Phone'], 'tel')}
              {renderEditableField(result.id, sectionKey, 'City', 'Address.City', sectionData?.['Address']?.['City'])}
              {renderEditableField(result.id, sectionKey, 'State/Governorate', 'Address.Governorate/State', sectionData?.['Address']?.['Governorate/State'])}
              {renderEditableField(result.id, sectionKey, 'Country', 'Address.Country', sectionData?.['Address']?.['Country'])}
            </div>
          )}
          
          {sectionKey === 'Role & Employment' && (
            <div className="grid md:grid-cols-2 gap-4">
              {renderEditableField(result.id, sectionKey, 'Job Title', 'Current job title', sectionData?.['Current job title'])}
              {renderEditableField(result.id, sectionKey, 'Department', 'Department', sectionData?.['Department'])}
              {renderEditableField(result.id, sectionKey, 'Manager', 'Manager', sectionData?.['Manager'])}
              {renderEditableField(result.id, sectionKey, 'Employment Type', 'Employment type', sectionData?.['Employment type'])}
              {renderEditableField(result.id, sectionKey, 'Start Date', 'Start date', sectionData?.['Start date'], 'date')}
              {renderEditableField(result.id, sectionKey, 'Work Location', 'Work location', sectionData?.['Work location'])}
              {renderEditableField(result.id, sectionKey, 'Shift', 'Shift', sectionData?.['Shift'])}
              {renderEditableField(result.id, sectionKey, 'Visa Status', 'Work eligibility / visa status', sectionData?.['Work eligibility / visa status'])}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <FileText className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">No Results Found</h2>
          <p className="text-muted-foreground mb-6">
            {userRole === 'admin' 
              ? "No employee data has been processed yet." 
              : "You haven't completed the employee intake process yet."
            }
          </p>
          <Button onClick={() => navigate('/employee/intake')} className="bg-gradient-primary">
            Go to Employee Intake
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Employee Results</h1>
            <p className="text-muted-foreground">
              {userRole === 'admin' 
                ? `Viewing all employee data (${results.length} employees)` 
                : "View and edit your employee profile information"
              }
            </p>
          </div>
          <Badge variant={userRole === 'admin' ? 'destructive' : 'secondary'}>
            {userRole === 'admin' ? (
              <Shield className="h-3 w-3 mr-1" />
            ) : (
              <User className="h-3 w-3 mr-1" />
            )}
            {userRole.charAt(0).toUpperCase() + userRole.slice(1)}
          </Badge>
        </div>
      </div>

      {userRole === 'admin' && results.length > 1 && (
        <div className="mb-6">
          <Label htmlFor="employee-select" className="text-sm font-medium">
            Select Employee
          </Label>
          <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
            <SelectTrigger id="employee-select" className="w-full max-w-md mt-1">
              <SelectValue placeholder="All Employees" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Employees</SelectItem>
              {results.map((result) => (
                <SelectItem key={result.id} value={result.id}>
                  {result.structured_data?.['Identity & Contact']?.['username'] || 
                   result.structured_data?.['Identity & Contact']?.['cv_name'] ||
                   result.structured_data?.['Identity & Contact']?.['Full legal name'] || 
                   `Employee ${result.id.slice(0, 8)}...`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-8">
        {results
          .filter(result => selectedEmployee === 'all' || result.id === selectedEmployee)
          .map((result) => (
          <Card key={result.id} className="shadow-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center text-xl">
                  <Users className="h-5 w-5 mr-2" />
                  {result.structured_data?.['Identity & Contact']?.['Full legal name'] || 
                   `Employee Profile`}
                </CardTitle>
                <div className="flex items-center gap-2">
                  <ExcelExport data={[result]} filename={`employee_${result.id}.xlsx`} />
                </div>
                <div className="flex items-center space-x-2">
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    Updated {new Date(result.updated_at).toLocaleDateString()}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="identity" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="identity">Identity</TabsTrigger>
                  <TabsTrigger value="employment">Employment</TabsTrigger>
                  <TabsTrigger value="education">Education</TabsTrigger>
                  <TabsTrigger value="other">Other</TabsTrigger>
                </TabsList>
                
                <TabsContent value="identity" className="space-y-4 mt-6">
                  {renderSection(
                    result, 
                    'Identity & Contact', 
                    result.structured_data?.['Identity & Contact'], 
                    <User className="h-4 w-4 mr-2" />, 
                    'Identity & Contact Information'
                  )}
                </TabsContent>
                
                <TabsContent value="employment" className="space-y-4 mt-6">
                  {renderSection(
                    result, 
                    'Role & Employment', 
                    result.structured_data?.['Role & Employment'], 
                    <Building className="h-4 w-4 mr-2" />, 
                    'Current Role & Employment Details'
                  )}
                  
                  {/* Career History Section */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <Briefcase className="h-4 w-4 mr-2" />
                        Career History
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {result.structured_data?.['Career History']?.length > 0 ? (
                        <div className="space-y-4">
                          {result.structured_data['Career History'].map((job: any, index: number) => (
                            <Card key={index} className="border-l-4 border-l-primary">
                              <CardContent className="pt-4">
                                <div className="flex items-start justify-between mb-2">
                                  <div>
                                    <h4 className="font-semibold text-lg">{job.Title || 'Position Not Specified'}</h4>
                                    <p className="text-primary font-medium">{job.Company || 'Company Not Specified'}</p>
                                  </div>
                                  <Badge variant="outline" className="text-xs">
                                    {job['Start date'] || 'Start Date TBD'} - {job['End date'] || 'Present'}
                                  </Badge>
                                </div>
                                
                                {job.Responsibilities && job.Responsibilities.length > 0 && (
                                  <div className="mb-3">
                                    <h5 className="font-medium text-sm mb-2">Responsibilities:</h5>
                                    <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                                      {job.Responsibilities.map((responsibility: string, idx: number) => (
                                        <li key={idx}>{responsibility}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                
                                {job.Achievements && job.Achievements.length > 0 && (
                                  <div>
                                    <h5 className="font-medium text-sm mb-2">Achievements:</h5>
                                    <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                                      {job.Achievements.map((achievement: string, idx: number) => (
                                        <li key={idx}>{achievement}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 text-muted-foreground">
                          <Briefcase className="h-12 w-12 mx-auto mb-2 opacity-50" />
                          <p>No career history available</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
                
                <TabsContent value="education" className="space-y-4 mt-6">
                  {/* Education Section */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <GraduationCap className="h-4 w-4 mr-2" />
                        Education & Credentials
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {result.structured_data?.['Education & Credentials']?.['Degrees']?.length > 0 ? (
                        <div className="space-y-4">
                          {result.structured_data['Education & Credentials']['Degrees'].map((degree: any, index: number) => (
                            <Card key={index} className="border-l-4 border-l-success">
                              <CardContent className="pt-4">
                                <div className="grid md:grid-cols-2 gap-4">
                                  <div>
                                    <h4 className="font-semibold">{degree.Institution || 'Institution Not Specified'}</h4>
                                    <p className="text-muted-foreground">{degree.Major || 'Major Not Specified'}</p>
                                  </div>
                                  <div className="text-right">
                                    <Badge variant="outline">{degree.Level || 'Level Not Specified'}</Badge>
                                    <p className="text-sm text-muted-foreground mt-1">
                                      Graduated: {degree['Graduation Year'] || 'Year TBD'}
                                    </p>
                                    {degree.GPA && (
                                      <p className="text-sm text-muted-foreground">
                                        GPA: {degree.GPA}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 text-muted-foreground">
                          <GraduationCap className="h-12 w-12 mx-auto mb-2 opacity-50" />
                          <p>No education data available</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Skills Section */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <FileText className="h-4 w-4 mr-2" />
                        Skills & Tools
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {result.structured_data?.['Skills & Tools']?.['Technical skills']?.length > 0 && (
                          <div>
                            <h5 className="font-medium mb-2">Technical Skills</h5>
                            <div className="flex flex-wrap gap-2">
                              {result.structured_data['Skills & Tools']['Technical skills'].map((skill: any, index: number) => (
                                <Badge key={index} variant="secondary">
                                  {typeof skill === 'string' ? skill : skill.Skill}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {result.structured_data?.['Skills & Tools']?.['Business/Soft skills']?.length > 0 && (
                          <div>
                            <h5 className="font-medium mb-2">Business/Soft Skills</h5>
                            <div className="flex flex-wrap gap-2">
                              {result.structured_data['Skills & Tools']['Business/Soft skills'].map((skill: string, index: number) => (
                                <Badge key={index} variant="outline">
                                  {skill}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {result.structured_data?.['Skills & Tools']?.['Tools used']?.length > 0 && (
                          <div>
                            <h5 className="font-medium mb-2">Tools Used</h5>
                            <div className="flex flex-wrap gap-2">
                              {result.structured_data['Skills & Tools']['Tools used'].map((tool: string, index: number) => (
                                <Badge key={index} variant="outline" className="bg-muted">
                                  {tool}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {(!result.structured_data?.['Skills & Tools']?.['Technical skills']?.length && 
                          !result.structured_data?.['Skills & Tools']?.['Business/Soft skills']?.length && 
                          !result.structured_data?.['Skills & Tools']?.['Tools used']?.length) && (
                          <div className="text-center py-6 text-muted-foreground">
                            <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
                            <p>No skills data available</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
                
                <TabsContent value="other" className="space-y-4 mt-6">
                  {/* Social/Professional Profiles */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <Linkedin className="h-4 w-4 mr-2" />
                        Social & Professional Profiles
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid md:grid-cols-2 gap-4">
                        {result.structured_data?.['Public Social/Professional']?.['LinkedIn profile'] && (
                          <div className="flex items-center space-x-2">
                            <Linkedin className="h-4 w-4 text-blue-600" />
                            <span className="text-sm">
                              {result.structured_data['Public Social/Professional']['LinkedIn profile']}
                            </span>
                          </div>
                        )}
                        {result.structured_data?.['Public Social/Professional']?.['GitHub/Portfolio/Behance'] && (
                          <div className="flex items-center space-x-2">
                            <Github className="h-4 w-4" />
                            <span className="text-sm">
                              {result.structured_data['Public Social/Professional']['GitHub/Portfolio/Behance']}
                            </span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Personal Information */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <User className="h-4 w-4 mr-2" />
                        Personal Information
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid md:grid-cols-2 gap-4">
                        {result.structured_data?.['Personal']?.['Marital status'] && (
                          <div>
                            <Label className="text-xs font-medium text-muted-foreground">Marital Status</Label>
                            <div className="text-sm">{result.structured_data['Personal']['Marital status']}</div>
                          </div>
                        )}
                        {result.structured_data?.['Personal']?.['Dependents count'] && (
                          <div>
                            <Label className="text-xs font-medium text-muted-foreground">Dependents</Label>
                            <div className="text-sm">{result.structured_data['Personal']['Dependents count']}</div>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Emergency Contacts */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center text-lg">
                        <Phone className="h-4 w-4 mr-2" />
                        Emergency Contacts & Banking
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {result.structured_data?.['Emergency & Payroll-lite']?.['Emergency contacts']?.length > 0 ? (
                        <div className="space-y-4">
                          {result.structured_data['Emergency & Payroll-lite']['Emergency contacts'].map((contact: any, index: number) => (
                            <div key={index} className="border-l-4 border-l-warning pl-4">
                              <div className="grid md:grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs font-medium text-muted-foreground">Name</Label>
                                  <div className="text-sm">{contact.Name || 'Not provided'}</div>
                                </div>
                                <div>
                                  <Label className="text-xs font-medium text-muted-foreground">Relation</Label>
                                  <div className="text-sm">{contact.Relation || 'Not provided'}</div>
                                </div>
                                <div>
                                  <Label className="text-xs font-medium text-muted-foreground">Phone</Label>
                                  <div className="text-sm">{contact.Phone || 'Not provided'}</div>
                                </div>
                                <div>
                                  <Label className="text-xs font-medium text-muted-foreground">Location</Label>
                                  <div className="text-sm">{contact.Locality || 'Not provided'}</div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 text-muted-foreground">
                          <Phone className="h-12 w-12 mx-auto mb-2 opacity-50" />
                          <p>No emergency contact information available</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Voice Assistant now global - available on all pages */}
    </div>
  );
};

export default Results;