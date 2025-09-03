import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { User, Briefcase, GraduationCap, Star, Link, FileText, Edit, Save, X } from "lucide-react";
import { useState } from "react";

interface StructuredDataDisplayProps {
  structuredData: any;
  extractedData: string;
  onSave?: (editedData: any) => void;
}

export const StructuredDataDisplay = ({ structuredData, extractedData, onSave }: StructuredDataDisplayProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState(structuredData || {});

  const handleSave = () => {
    onSave?.(editData);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditData(structuredData || {});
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

  const renderEditableField = (label: string, value: any, path: string[], type: 'text' | 'email' | 'tel' | 'textarea' = 'text') => {
    if (isEditing) {
      const Component = type === 'textarea' ? Textarea : Input;
      return (
        <div>
          <label className="text-sm font-medium text-muted-foreground">{label}</label>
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
      <div>
        <label className="text-sm font-medium text-muted-foreground">{label}</label>
        <p className="text-foreground">{value || 'Not provided'}</p>
      </div>
    );
  };
  if (!structuredData) {
    return (
      <div className="bg-gray-50 rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-4 text-gray-900">Extracted Information</h3>
        <div className="bg-white rounded border p-4 max-h-96 overflow-y-auto">
          <pre className="text-sm text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
            {extractedData}
          </pre>
        </div>
        
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-gray-600">
          <div className="flex items-center">
            <FileText className="h-4 w-4 mr-2 text-blue-500" />
            <span>Characters: {extractedData.length.toLocaleString()}</span>
          </div>
          <div className="flex items-center">
            <User className="h-4 w-4 mr-2 text-green-500" />
            <span>Words: {extractedData.split(/\s+/).filter(word => word.length > 0).length.toLocaleString()}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Edit Controls */}
      <div className="flex justify-end gap-2">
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

      {/* Identity & Contact */}
      {(structuredData["Identity & Contact"] || isEditing) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <User className="h-5 w-5 mr-2 text-primary" />
              Identity & Contact Information
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderEditableField("Full Legal Name", editData["Identity & Contact"]?.["Full legal name"], ["Identity & Contact", "Full legal name"])}
            {renderEditableField("Preferred Name", editData["Identity & Contact"]?.["Preferred name"], ["Identity & Contact", "Preferred name"])}
            {renderEditableField("Personal Email", editData["Identity & Contact"]?.["Email"]?.["Personal"], ["Identity & Contact", "Email", "Personal"], "email")}
            {renderEditableField("Work Email", editData["Identity & Contact"]?.["Email"]?.["Work"], ["Identity & Contact", "Email", "Work"], "email")}
            {renderEditableField("Phone", editData["Identity & Contact"]?.["Phone"], ["Identity & Contact", "Phone"], "tel")}
            {renderEditableField("Nationality", editData["Identity & Contact"]?.["Nationality"], ["Identity & Contact", "Nationality"])}
            {renderEditableField("Date of Birth", editData["Identity & Contact"]?.["Date of birth"], ["Identity & Contact", "Date of birth"])}
            {renderEditableField("National ID", editData["Identity & Contact"]?.["National ID number & issuer"], ["Identity & Contact", "National ID number & issuer"])}
          </CardContent>
        </Card>
      )}

      {/* Role & Employment */}
      {(structuredData["Role & Employment"] || isEditing) && (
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
            {renderEditableField("Start Date", editData["Role & Employment"]?.["Start date"], ["Role & Employment", "Start date"])}
            {renderEditableField("Work Location", editData["Role & Employment"]?.["Work location"], ["Role & Employment", "Work location"])}
            {renderEditableField("Work Eligibility", editData["Role & Employment"]?.["Work eligibility / visa status"], ["Role & Employment", "Work eligibility / visa status"])}
          </CardContent>
        </Card>
      )}

      {/* Education & Credentials */}
      {structuredData["Education & Credentials"] && (
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <GraduationCap className="h-5 w-5 mr-2 text-purple-500" />
              Education & Credentials
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {structuredData["Education & Credentials"]["Degrees"]?.length > 0 && (
              <div>
                <label className="text-sm font-medium text-gray-500 mb-2 block">Education</label>
                {structuredData["Education & Credentials"]["Degrees"].map((degree, index) => (
                  <div key={index} className="bg-gray-50 p-3 rounded-lg mb-2">
                    <p className="font-medium">{degree.Level} in {degree.Major}</p>
                    <p className="text-sm text-gray-600">{degree.Institution} - {degree["Graduation Year"]}</p>
                  </div>
                ))}
              </div>
            )}
            {structuredData["Education & Credentials"]["Certifications"]?.length > 0 && (
              <div>
                <label className="text-sm font-medium text-gray-500 mb-2 block">Certifications</label>
                {structuredData["Education & Credentials"]["Certifications"].map((cert, index) => (
                  <div key={index} className="bg-gray-50 p-3 rounded-lg mb-2">
                    <p className="font-medium">{cert.Name}</p>
                    <p className="text-sm text-gray-600">{cert.Issuer} - {cert.Validity}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Skills & Tools */}
      {structuredData["Skills & Tools"] && (
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <Star className="h-5 w-5 mr-2 text-yellow-500" />
              Skills & Tools
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {structuredData["Skills & Tools"]["Technical skills"]?.length > 0 && (
              <div>
                <label className="text-sm font-medium text-gray-500 mb-2 block">Technical Skills</label>
                <div className="flex flex-wrap gap-2">
                  {structuredData["Skills & Tools"]["Technical skills"].map((skill, index) => (
                    <Badge key={index} variant="secondary">
                      {skill.Skill} {skill["Proficiency (1-5)"] && `(${skill["Proficiency (1-5)"]})`}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {structuredData["Skills & Tools"]["Business/Soft skills"]?.length > 0 && (
              <div>
                <label className="text-sm font-medium text-gray-500 mb-2 block">Soft Skills</label>
                <div className="flex flex-wrap gap-2">
                  {structuredData["Skills & Tools"]["Business/Soft skills"].map((skill, index) => (
                    <Badge key={index} variant="outline">{skill}</Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Professional Links */}
      {(structuredData["Public Social/Professional"] || isEditing) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <Link className="h-5 w-5 mr-2 text-primary" />
              Professional Links
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderEditableField("LinkedIn Profile", editData["Public Social/Professional"]?.["LinkedIn profile"], ["Public Social/Professional", "LinkedIn profile"])}
            {renderEditableField("GitHub/Portfolio", editData["Public Social/Professional"]?.["GitHub/Portfolio/Behance"], ["Public Social/Professional", "GitHub/Portfolio/Behance"])}
          </CardContent>
        </Card>
      )}

      {/* Raw Text (Collapsible) */}
      <Card className="bg-gray-50">
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <FileText className="h-5 w-5 mr-2 text-gray-500" />
            Raw Extracted Text
            <Badge variant="outline" className="ml-2">Optional Review</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <details className="group">
            <summary className="cursor-pointer text-blue-600 hover:text-blue-800 font-medium">
              Click to view raw extracted text
            </summary>
            <div className="mt-4 bg-white rounded border p-4 max-h-96 overflow-y-auto">
              <pre className="text-sm text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
                {extractedData}
              </pre>
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
};