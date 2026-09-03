import { useState } from "react";
import { calculateAge } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { DataValidationDisplay } from "@/components/DataValidationDisplay";
import { UnsavedChangesWarning } from "@/components/UnsavedChangesWarning";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SourceBadge, type FieldSources } from "@/components/SourceBadge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, Plus, Trash2, Save, X, Edit, User, Briefcase, GraduationCap, Star, Link, FileText, Shield, Clock, Heart, Phone, Building, MapPin } from "lucide-react";

interface StructuredDataDisplayProps {
  structuredData: any;
  extractedData: string;
  onSave?: (editedData: any) => void;
  /** Provenance map keyed by dotted field path, e.g. "Role & Employment.Current job title" */
  fieldSources?: FieldSources | null;
}

export const StructuredDataDisplay = ({ structuredData, extractedData, onSave, fieldSources }: StructuredDataDisplayProps) => {
  const [isEditing, setIsEditing] = useState(false);
  
  // Initialize with complete structure if no data exists
  const getDefaultData = () => ({
    "Identity & Contact": {
      "linkedin_username": "",
      "national_id_name": "",
      "cv_name": "",
      "Full legal name": "",
      "Preferred name": "",
      "Date of birth": "",
      "Age": "",
      "Nationality": "",
      "National ID number & issuer": "",
      "Passport number & expiry": "",
      "Email": { "Work": "", "Personal": "" },
      "Phone": "",
      "Address": { "City": "", "Governorate/State": "", "Country": "", "Postal Code": "" }
    },
    "Role & Employment": {
      "Current job title": "",
      "Department": "",
      "Manager": "",
      "Employment type": "",
      "Start date": "",
      "Probation end date": "",
      "Work location": "",
      "Shift": "",
      "Work eligibility / visa status": ""
    },
    "Career History": [],
    "Manager/Supervisor References": [],
    "Education & Credentials": {
      "Degrees": [],
      "Certifications": [],
      "Licenses/Regulatory Registrations": []
    },
    "Skills & Tools": {
      "Technical skills": [],
      "Business/Soft skills": [],
      "Tools used": []
    },
    "Compliance & Security": {
      "Background check status/date": "",
      "Sanctions/PEP screening result": "",
      "NDA signed date/version": "",
      "Security training completion/certifications": [],
      "Equipment/assets assigned": []
    },
    "Availability & Work Patterns": {
      "Preferred working hours/timezone": "",
      "On-call eligibility": "",
      "Travel readiness %": ""
    },
    "Health & Safety": {
      "Fitness-for-work attestation": "",
      "PPE sizing": ""
    },
    "Emergency & Payroll-lite": {
      "Emergency contacts": [],
      "Bank details": { "IBAN": "", "SWIFT": "" },
      "Tax ID": ""
    },
    "Public Social/Professional": {
      "LinkedIn profile": "",
      "GitHub": "",
      "GitHub/Portfolio/Behance": "",
      "All links": []
    },
    "Personal": {
      "Marital status": "",
      "Dependents count": "",
      "Accessibility accommodations needed": ""
    }
  });

  const [editData, setEditData] = useState(() => {
    const defaultData = getDefaultData();
    return structuredData ? { ...defaultData, ...structuredData } : defaultData;
  });

  const handleSave = () => {
    onSave?.(editData);
    setIsEditing(false);
  };

  const handleCancel = () => {
    const defaultData = getDefaultData();
    setEditData(structuredData ? { ...defaultData, ...structuredData } : defaultData);
    setIsEditing(false);
  };

  const updateEditData = (path: string[], value: any) => {
    const newData = { ...editData };
    let current = newData;
    
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {};
      current = current[path[i]];
    }
    
    current[path[path.length - 1]] = value;
    setEditData(newData);
  };

  // Pick an alternative value offered by another source and persist it immediately
  const applyAlternative = (path: string[], value: string) => {
    const newData = JSON.parse(JSON.stringify(editData));
    let current = newData;
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {};
      current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
    setEditData(newData);
    if (!isEditing) onSave?.(newData);
  };

  const renderProvenance = (path: string[]) => {
    const prov = fieldSources?.[path.join('.')];
    if (!prov) return null;
    const alternatives = (prov.alternatives || []).filter((a) => a.value && a.value !== 'merged');
    return (
      <span className="inline-flex items-center gap-1 align-middle">
        <SourceBadge source={prov.source} />
        {alternatives.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-5 items-center gap-0.5 rounded border border-dashed border-border px-1.5 text-[10px] text-muted-foreground hover:bg-muted"
                title="Other sources found a different value"
              >
                +{alternatives.length} <ChevronDown className="h-3 w-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-xs">
              <DropdownMenuLabel className="text-xs">Use value from another source</DropdownMenuLabel>
              {alternatives.map((alt, i) => (
                <DropdownMenuItem key={i} onClick={() => applyAlternative(path, alt.value)} className="flex items-start gap-2">
                  <SourceBadge source={alt.source} className="mt-0.5 shrink-0" />
                  <span className="break-words text-sm">{alt.value}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </span>
    );
  };

  const renderEditableField = (label: string, value: any, path: string[], type: 'text' | 'email' | 'tel' | 'textarea' | 'date' = 'text') => {
    if (isEditing) {
      const Component = type === 'textarea' ? Textarea : Input;
      return (
        <div>
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">{label}{renderProvenance(path)}</label>
          <Component
            type={type === 'textarea' ? undefined : type}
            value={value || ''}
            onChange={(e) => updateEditData(path, e.target.value)}
            className="mt-1"
          />
        </div>
      );
    }
    
    return (
      <div className="min-w-0">
        <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">{label}{renderProvenance(path)}</label>
        <p className="text-foreground break-words [overflow-wrap:anywhere] whitespace-pre-wrap">{value || 'Not provided'}</p>
      </div>
    );
  };

  const addArrayItem = (path: string[], defaultItem: any) => {
    const newData = { ...editData };
    let current = newData;
    
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {};
      current = current[path[i]];
    }
    
    const arrayField = path[path.length - 1];
    if (!current[arrayField]) current[arrayField] = [];
    current[arrayField].push(defaultItem);
    setEditData(newData);
  };

  const removeArrayItem = (path: string[], index: number) => {
    const newData = { ...editData };
    let current = newData;
    
    for (let i = 0; i < path.length - 1; i++) {
      current = current[path[i]];
    }
    
    current[path[path.length - 1]].splice(index, 1);
    setEditData(newData);
  };

  if (!structuredData && !extractedData) {
    return <div>No data available</div>;
  }

  if (!structuredData) {
    return (
      <div className="bg-muted/50 rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-4">Extracted Information</h3>
        <div className="bg-background rounded border p-4 max-h-96 overflow-y-auto">
          <pre className="text-sm text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed">
            {extractedData}
          </pre>
        </div>
        
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-muted-foreground">
          <div className="flex items-center">
            <FileText className="h-4 w-4 mr-2 text-primary" />
            <span>Characters: {extractedData.length.toLocaleString()}</span>
          </div>
          <div className="flex items-center">
            <User className="h-4 w-4 mr-2 text-primary" />
            <span>Words: {extractedData.split(/\s+/).filter(word => word.length > 0).length.toLocaleString()}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Edit Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {fieldSources && Object.keys(fieldSources).length > 0 ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Filled from your data pool:
            <SourceBadge source="id_front" /> <SourceBadge source="cv" /> <SourceBadge source="linkedin" /> <SourceBadge source="derived" />
            <span className="ml-1">— a dashed “+1” means another source disagreed; click it to switch.</span>
          </p>
        ) : <span />}
        <div className="flex gap-2">
        {isEditing ? (
          <>
            <Button variant="outline" onClick={handleCancel} size="sm">
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <Button onClick={handleSave} size="sm">
              <Save className="h-4 w-4 mr-2" />
              Save Changes
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setIsEditing(true)} size="sm">
            <Edit className="h-4 w-4 mr-2" />
            Edit Information
          </Button>
        )}
        </div>
      </div>

      {/* Identity & Contact */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <User className="h-5 w-5 mr-2 text-primary" />
            Identity & Contact Information
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderEditableField("LinkedIn Username", editData["Identity & Contact"]?.["linkedin_username"], ["Identity & Contact", "linkedin_username"])}
          {renderEditableField("National ID Name", editData["Identity & Contact"]?.["national_id_name"], ["Identity & Contact", "national_id_name"])}
          {renderEditableField("CV Name", editData["Identity & Contact"]?.["cv_name"], ["Identity & Contact", "cv_name"])}
          {renderEditableField("Full Legal Name", editData["Identity & Contact"]?.["Full legal name"], ["Identity & Contact", "Full legal name"])}
          {renderEditableField("Preferred Name", editData["Identity & Contact"]?.["Preferred name"], ["Identity & Contact", "Preferred name"])}
          {renderEditableField("Date of Birth", editData["Identity & Contact"]?.["Date of birth"], ["Identity & Contact", "Date of birth"], "date")}
          {renderEditableField("Age", calculateAge(editData["Identity & Contact"]?.["Date of birth"]) || editData["Identity & Contact"]?.["Age"], ["Identity & Contact", "Age"])}
          {renderEditableField("Nationality", editData["Identity & Contact"]?.["Nationality"], ["Identity & Contact", "Nationality"])}
          {renderEditableField("National ID", editData["Identity & Contact"]?.["National ID number & issuer"], ["Identity & Contact", "National ID number & issuer"])}
          {renderEditableField("Passport Number & Expiry", editData["Identity & Contact"]?.["Passport number & expiry"], ["Identity & Contact", "Passport number & expiry"])}
          {renderEditableField("Personal Email", editData["Identity & Contact"]?.["Email"]?.["Personal"], ["Identity & Contact", "Email", "Personal"], "email")}
          {renderEditableField("Work Email", editData["Identity & Contact"]?.["Email"]?.["Work"], ["Identity & Contact", "Email", "Work"], "email")}
          {renderEditableField("Phone", editData["Identity & Contact"]?.["Phone"], ["Identity & Contact", "Phone"], "tel")}
          {renderEditableField("City", editData["Identity & Contact"]?.["Address"]?.["City"], ["Identity & Contact", "Address", "City"])}
          {renderEditableField("State/Governorate", editData["Identity & Contact"]?.["Address"]?.["Governorate/State"], ["Identity & Contact", "Address", "Governorate/State"])}
          {renderEditableField("Country", editData["Identity & Contact"]?.["Address"]?.["Country"], ["Identity & Contact", "Address", "Country"])}
          {renderEditableField("Postal Code", editData["Identity & Contact"]?.["Address"]?.["Postal Code"], ["Identity & Contact", "Address", "Postal Code"])}
        </CardContent>
      </Card>

      {/* Role & Employment */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Briefcase className="h-5 w-5 mr-2 text-primary" />
            Role & Employment
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderEditableField("Current Job Title", editData["Role & Employment"]?.["Current job title"], ["Role & Employment", "Current job title"])}
          {renderEditableField("Department", editData["Role & Employment"]?.["Department"], ["Role & Employment", "Department"])}
          {renderEditableField("Manager", editData["Role & Employment"]?.["Manager"], ["Role & Employment", "Manager"])}
          {renderEditableField("Employment Type", editData["Role & Employment"]?.["Employment type"], ["Role & Employment", "Employment type"])}
          {renderEditableField("Start Date", editData["Role & Employment"]?.["Start date"], ["Role & Employment", "Start date"], "date")}
          {renderEditableField("Probation End Date", editData["Role & Employment"]?.["Probation end date"], ["Role & Employment", "Probation end date"], "date")}
          {renderEditableField("Work Location", editData["Role & Employment"]?.["Work location"], ["Role & Employment", "Work location"])}
          {renderEditableField("Shift", editData["Role & Employment"]?.["Shift"], ["Role & Employment", "Shift"])}
          {renderEditableField("Work Eligibility / Visa Status", editData["Role & Employment"]?.["Work eligibility / visa status"], ["Role & Employment", "Work eligibility / visa status"])}
        </CardContent>
      </Card>

      {/* Career History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Building className="h-5 w-5 mr-2 text-primary" />
            Career History
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(editData["Career History"] || []).map((job: any, index: number) => (
            <div key={index} className="bg-muted/50 p-4 rounded-lg space-y-3">
              <div className="flex justify-between items-start">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                  {renderEditableField("Company", job.Company, ["Career History", index.toString(), "Company"])}
                  {renderEditableField("Title", job.Title, ["Career History", index.toString(), "Title"])}
                  {renderEditableField("Start Date", job["Start date"], ["Career History", index.toString(), "Start date"], "date")}
                  {renderEditableField("End Date", job["End date"], ["Career History", index.toString(), "End date"], "date")}
                </div>
                {isEditing && (
                  <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Career History"], index)}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {renderEditableField("Responsibilities", 
                Array.isArray(job.Responsibilities) ? job.Responsibilities.join(', ') : (job.Responsibilities || ''), 
                ["Career History", index.toString(), "Responsibilities"], "textarea")}
              {renderEditableField("Achievements", 
                Array.isArray(job.Achievements) ? job.Achievements.join(', ') : (job.Achievements || ''), 
                ["Career History", index.toString(), "Achievements"], "textarea")}
            </div>
          ))}
          {isEditing && (
            <Button 
              variant="outline" 
              onClick={() => addArrayItem(["Career History"], { Company: "", Title: "", "Start date": "", "End date": "", Responsibilities: [], Achievements: [] })}
            >
              Add Career Entry
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Manager/Supervisor References */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Phone className="h-5 w-5 mr-2 text-primary" />
            Manager/Supervisor References
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(editData["Manager/Supervisor References"] || []).map((ref: any, index: number) => (
            <div key={index} className="bg-muted/50 p-4 rounded-lg">
              <div className="flex justify-between items-start">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                  {renderEditableField("Name", ref.Name, ["Manager/Supervisor References", index.toString(), "Name"])}
                  {renderEditableField("Email", ref.Email, ["Manager/Supervisor References", index.toString(), "Email"], "email")}
                </div>
                {isEditing && (
                  <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Manager/Supervisor References"], index)}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
          {isEditing && (
            <Button 
              variant="outline" 
              onClick={() => addArrayItem(["Manager/Supervisor References"], { Name: "", Email: "" })}
            >
              Add Reference
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Education & Credentials */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <GraduationCap className="h-5 w-5 mr-2 text-primary" />
            Education & Credentials
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Degrees */}
          <div>
            <h4 className="font-medium mb-3">Degrees</h4>
            {(editData["Education & Credentials"]?.Degrees || []).map((degree: any, index: number) => (
              <div key={index} className="bg-muted/50 p-3 rounded-lg mb-3">
                <div className="flex justify-between items-start">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                    {renderEditableField("Institution", degree.Institution, ["Education & Credentials", "Degrees", index.toString(), "Institution"])}
                    {renderEditableField("Major", degree.Major, ["Education & Credentials", "Degrees", index.toString(), "Major"])}
                    {renderEditableField("Level", degree.Level, ["Education & Credentials", "Degrees", index.toString(), "Level"])}
                    {renderEditableField("Graduation Year", degree["Graduation Year"], ["Education & Credentials", "Degrees", index.toString(), "Graduation Year"])}
                    {renderEditableField("GPA", degree["GPA"], ["Education & Credentials", "Degrees", index.toString(), "GPA"])}
                  </div>
                  {isEditing && (
                    <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Education & Credentials", "Degrees"], index)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {isEditing && (
              <Button 
                variant="outline" 
                onClick={() => addArrayItem(["Education & Credentials", "Degrees"], { Institution: "", Major: "", Level: "", "Graduation Year": "", "GPA": "" })}
              >
                Add Degree
              </Button>
            )}
          </div>

          {/* Certifications */}
          <div>
            <h4 className="font-medium mb-3">Certifications</h4>
            {(editData["Education & Credentials"]?.Certifications || []).map((cert: any, index: number) => (
              <div key={index} className="bg-muted/50 p-3 rounded-lg mb-3">
                <div className="flex justify-between items-start">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-w-0">

                    {renderEditableField("Name", cert.Name, ["Education & Credentials", "Certifications", index.toString(), "Name"])}
                    {renderEditableField("Issuer", cert.Issuer, ["Education & Credentials", "Certifications", index.toString(), "Issuer"])}
                    {renderEditableField("ID", cert.ID, ["Education & Credentials", "Certifications", index.toString(), "ID"])}
                    {renderEditableField("Validity", cert.Validity, ["Education & Credentials", "Certifications", index.toString(), "Validity"])}
                    {renderEditableField("Expiry", cert.Expiry, ["Education & Credentials", "Certifications", index.toString(), "Expiry"], "date")}
                    {renderEditableField("Evidence", cert.Evidence, ["Education & Credentials", "Certifications", index.toString(), "Evidence"])}
                  </div>
                  {isEditing && (
                    <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Education & Credentials", "Certifications"], index)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {isEditing && (
              <Button 
                variant="outline" 
                onClick={() => addArrayItem(["Education & Credentials", "Certifications"], { Name: "", Issuer: "", ID: "", Validity: "", Expiry: "", Evidence: "" })}
              >
                Add Certification
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Skills & Tools */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Star className="h-5 w-5 mr-2 text-primary" />
            Skills & Tools
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Technical Skills */}
          <div>
            <h4 className="font-medium mb-3">Technical Skills</h4>
            {(editData["Skills & Tools"]?.["Technical skills"] || []).map((skill: any, index: number) => (
              <div key={index} className="bg-muted/50 p-3 rounded-lg mb-3">
                <div className="flex justify-between items-start">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                    {renderEditableField("Skill", skill.Skill, ["Skills & Tools", "Technical skills", index.toString(), "Skill"])}
                    {renderEditableField("Proficiency (1-5)", skill["Proficiency (1-5)"], ["Skills & Tools", "Technical skills", index.toString(), "Proficiency (1-5)"])}
                  </div>
                  {isEditing && (
                    <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Skills & Tools", "Technical skills"], index)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {isEditing && (
              <Button 
                variant="outline" 
                onClick={() => addArrayItem(["Skills & Tools", "Technical skills"], { Skill: "", "Proficiency (1-5)": "" })}
              >
                Add Technical Skill
              </Button>
            )}
          </div>

          {/* Soft Skills */}
          <div>
            <h4 className="font-medium mb-3">Business/Soft Skills</h4>
            <div className="space-y-2">
              {(editData["Skills & Tools"]?.["Business/Soft skills"] || []).map((skill: string, index: number) => (
                <div key={index} className="flex items-center gap-2">
                  {isEditing ? (
                    <>
                      <Input
                        value={skill}
                        onChange={(e) => {
                          const newSkills = [...(editData["Skills & Tools"]?.["Business/Soft skills"] || [])];
                          newSkills[index] = e.target.value;
                          updateEditData(["Skills & Tools", "Business/Soft skills"], newSkills);
                        }}
                        className="flex-1"
                      />
                      <Button variant="outline" size="sm" onClick={() => {
                        const newSkills = [...(editData["Skills & Tools"]?.["Business/Soft skills"] || [])];
                        newSkills.splice(index, 1);
                        updateEditData(["Skills & Tools", "Business/Soft skills"], newSkills);
                      }}>
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="outline">{skill}</Badge>
                  )}
                </div>
              ))}
              {isEditing && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const current = editData["Skills & Tools"]?.["Business/Soft skills"] || [];
                    updateEditData(["Skills & Tools", "Business/Soft skills"], [...current, ""]);
                  }}
                >
                  Add Soft Skill
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Professional Links */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Link className="h-5 w-5 mr-2 text-primary" />
            Professional Links
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderEditableField("LinkedIn Profile", editData["Public Social/Professional"]?.["LinkedIn profile"], ["Public Social/Professional", "LinkedIn profile"])}
            {renderEditableField("GitHub", editData["Public Social/Professional"]?.["GitHub"], ["Public Social/Professional", "GitHub"])}
            {renderEditableField("Other Portfolio / Websites", editData["Public Social/Professional"]?.["GitHub/Portfolio/Behance"], ["Public Social/Professional", "GitHub/Portfolio/Behance"])}
          </div>

          {(() => {
            const links: Array<{ url: string; kind?: string; label?: string; source?: string }> =
              Array.isArray(editData["Public Social/Professional"]?.["All links"]) ? editData["Public Social/Professional"]["All links"] : [];
            if (links.length === 0) return null;
            return (
              <div className="min-w-0">
                <h4 className="font-medium mb-3">All saved links ({links.length})</h4>
                <ul className="space-y-2">
                  {links.map((l, i) => (
                    <li key={`${l.url}-${i}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 min-w-0">
                      <Badge variant="secondary" className="shrink-0">{l.label || l.kind || "Link"}</Badge>
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary underline-offset-4 hover:underline break-all [overflow-wrap:anywhere] min-w-0"
                      >
                        {l.url}
                      </a>
                      {l.source && <SourceBadge source={l.source as any} className="ml-auto shrink-0" />}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Emergency & Payroll */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Heart className="h-5 w-5 mr-2 text-primary" />
            Emergency & Payroll Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Emergency Contacts */}
          <div>
            <h4 className="font-medium mb-3">Emergency Contacts</h4>
            {(editData["Emergency & Payroll-lite"]?.["Emergency contacts"] || []).map((contact: any, index: number) => (
              <div key={index} className="bg-muted/50 p-4 rounded-lg mb-3">
                <div className="flex justify-between items-start">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                    {renderEditableField("Name", contact.Name, ["Emergency & Payroll-lite", "Emergency contacts", index.toString(), "Name"])}
                    {renderEditableField("Relation", contact.Relation, ["Emergency & Payroll-lite", "Emergency contacts", index.toString(), "Relation"])}
                    {renderEditableField("Phone", contact.Phone, ["Emergency & Payroll-lite", "Emergency contacts", index.toString(), "Phone"], "tel")}
                    {renderEditableField("Locality", contact.Locality, ["Emergency & Payroll-lite", "Emergency contacts", index.toString(), "Locality"])}
                  </div>
                  {isEditing && (
                    <Button variant="outline" size="sm" onClick={() => removeArrayItem(["Emergency & Payroll-lite", "Emergency contacts"], index)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {isEditing && (
              <Button 
                variant="outline" 
                onClick={() => addArrayItem(["Emergency & Payroll-lite", "Emergency contacts"], { Name: "", Relation: "", Phone: "", Locality: "" })}
              >
                Add Emergency Contact
              </Button>
            )}
          </div>

          {/* Bank Details */}
          <div>
            <h4 className="font-medium mb-3">Bank Details</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {renderEditableField("IBAN", editData["Emergency & Payroll-lite"]?.["Bank details"]?.["IBAN"], ["Emergency & Payroll-lite", "Bank details", "IBAN"])}
              {renderEditableField("SWIFT", editData["Emergency & Payroll-lite"]?.["Bank details"]?.["SWIFT"], ["Emergency & Payroll-lite", "Bank details", "SWIFT"])}
            </div>
          </div>

          {renderEditableField("Tax ID", editData["Emergency & Payroll-lite"]?.["Tax ID"], ["Emergency & Payroll-lite", "Tax ID"])}
        </CardContent>
      </Card>

      {/* Personal Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <User className="h-5 w-5 mr-2 text-primary" />
            Personal Information
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderEditableField("Marital Status", editData["Personal"]?.["Marital status"], ["Personal", "Marital status"])}
          {renderEditableField("Dependents Count", editData["Personal"]?.["Dependents count"], ["Personal", "Dependents count"])}
          {renderEditableField("Accessibility Accommodations", editData["Personal"]?.["Accessibility accommodations needed"], ["Personal", "Accessibility accommodations needed"], "textarea")}
        </CardContent>
      </Card>

      {/* Raw Text (Collapsible) */}
      <Card className="bg-muted/50">
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <FileText className="h-5 w-5 mr-2 text-muted-foreground" />
            Raw Extracted Text
            <Badge variant="outline" className="ml-2">Optional Review</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <details className="group">
            <summary className="cursor-pointer text-primary hover:text-primary/80 font-medium">
              Click to view raw extracted text
            </summary>
            <div className="mt-4 bg-background rounded border p-4 max-h-96 overflow-y-auto">
              <pre className="text-sm text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed">
                {extractedData}
              </pre>
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
};