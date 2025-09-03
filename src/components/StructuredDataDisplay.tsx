import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { User, Briefcase, GraduationCap, Star, Link, FileText } from "lucide-react";

interface StructuredDataDisplayProps {
  structuredData: any;
  extractedData: string;
}

export const StructuredDataDisplay = ({ structuredData, extractedData }: StructuredDataDisplayProps) => {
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
      {/* Identity & Contact */}
      {structuredData["Identity & Contact"] && (
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <User className="h-5 w-5 mr-2 text-blue-500" />
              Identity & Contact Information
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {structuredData["Identity & Contact"]["Full legal name"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Full Legal Name</label>
                <p className="text-gray-900">{structuredData["Identity & Contact"]["Full legal name"]}</p>
              </div>
            )}
            {structuredData["Identity & Contact"]["Email"]?.["Personal"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Email</label>
                <p className="text-gray-900">{structuredData["Identity & Contact"]["Email"]["Personal"]}</p>
              </div>
            )}
            {structuredData["Identity & Contact"]["Phone"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Phone</label>
                <p className="text-gray-900">{structuredData["Identity & Contact"]["Phone"]}</p>
              </div>
            )}
            {structuredData["Identity & Contact"]["Nationality"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Nationality</label>
                <p className="text-gray-900">{structuredData["Identity & Contact"]["Nationality"]}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Role & Employment */}
      {structuredData["Role & Employment"] && (
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <Briefcase className="h-5 w-5 mr-2 text-green-500" />
              Role & Employment
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {structuredData["Role & Employment"]["Current job title"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Current Job Title</label>
                <p className="text-gray-900">{structuredData["Role & Employment"]["Current job title"]}</p>
              </div>
            )}
            {structuredData["Role & Employment"]["Department"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Department</label>
                <p className="text-gray-900">{structuredData["Role & Employment"]["Department"]}</p>
              </div>
            )}
            {structuredData["Role & Employment"]["Employment type"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Employment Type</label>
                <p className="text-gray-900">{structuredData["Role & Employment"]["Employment type"]}</p>
              </div>
            )}
            {structuredData["Role & Employment"]["Work location"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Work Location</label>
                <p className="text-gray-900">{structuredData["Role & Employment"]["Work location"]}</p>
              </div>
            )}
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
      {structuredData["Public Social/Professional"] && (
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="flex items-center text-lg">
              <Link className="h-5 w-5 mr-2 text-blue-500" />
              Professional Links
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {structuredData["Public Social/Professional"]["LinkedIn profile"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">LinkedIn</label>
                <p className="text-blue-600 hover:underline">
                  <a href={structuredData["Public Social/Professional"]["LinkedIn profile"]} target="_blank" rel="noopener noreferrer">
                    {structuredData["Public Social/Professional"]["LinkedIn profile"]}
                  </a>
                </p>
              </div>
            )}
            {structuredData["Public Social/Professional"]["GitHub/Portfolio/Behance"] && (
              <div>
                <label className="text-sm font-medium text-gray-500">Portfolio/GitHub</label>
                <p className="text-blue-600 hover:underline">
                  <a href={structuredData["Public Social/Professional"]["GitHub/Portfolio/Behance"]} target="_blank" rel="noopener noreferrer">
                    {structuredData["Public Social/Professional"]["GitHub/Portfolio/Behance"]}
                  </a>
                </p>
              </div>
            )}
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