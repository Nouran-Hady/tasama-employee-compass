import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, ExternalLink, User, MapPin, Briefcase } from 'lucide-react';

interface ProcessedLinkedInData {
  name?: string;
  headline?: string;
  location?: string;
  about?: string;
  skills?: string[];
  experience?: Array<{
    company?: string;
    title?: string;
    duration?: string;
    description?: string;
  }>;
  education?: Array<{
    school?: string;
    degree?: string;
    field?: string;
    duration?: string;
  }>;
  connections?: number;
  profilePicture?: string;
}

interface ScrapingResult {
  success: boolean;
  rawData?: any;
  processedData?: ProcessedLinkedInData;
  message: string;
  error?: string;
}

export const LinkedInScraper = () => {
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ScrapingResult | null>(null);
  const { toast } = useToast();

  const handleScrape = async () => {
    if (!linkedinUrl.trim()) {
      toast({
        title: "URL Required",
        description: "Please enter a LinkedIn profile URL",
        variant: "destructive",
      });
      return;
    }

    // Validate LinkedIn URL format
    if (!linkedinUrl.includes('linkedin.com/in/')) {
      toast({
        title: "Invalid URL",
        description: "Please enter a valid LinkedIn profile URL (e.g., https://www.linkedin.com/in/username)",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    setResult(null);

    try {
      console.log('Calling LinkedIn scraper function...');
      const { data, error } = await supabase.functions.invoke('linkedin-scraper', {
        body: {
          linkedinUrl: linkedinUrl.trim()
        }
      });

      if (error) {
        console.error('Supabase function error:', error);
        throw new Error(error.message || 'Failed to call scraping function');
      }

      console.log('LinkedIn scraper response:', data);
      setResult(data);

      if (data.success) {
        toast({
          title: "Success",
          description: "LinkedIn profile data extracted successfully!",
        });
      } else {
        toast({
          title: "Scraping Failed",
          description: data.message || "Failed to extract LinkedIn data",
          variant: "destructive",
        });
      }

    } catch (error) {
      console.error('Error scraping LinkedIn profile:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process LinkedIn profile",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ExternalLink className="h-5 w-5" />
            LinkedIn Profile Scraper
          </CardTitle>
          <CardDescription>
            Extract and process LinkedIn profile data using ScrapingDog API and OpenAI
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              type="url"
              placeholder="https://www.linkedin.com/in/username"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              className="flex-1"
            />
            <Button 
              onClick={handleScrape} 
              disabled={isLoading}
              className="min-w-[120px]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Scraping...
                </>
              ) : (
                'Extract Data'
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-4">
          {result.success && result.processedData ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Processed Profile Data
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Basic Info */}
                <div className="space-y-2">
                  {result.processedData.name && (
                    <h3 className="text-2xl font-bold">{result.processedData.name}</h3>
                  )}
                  {result.processedData.headline && (
                    <p className="text-lg text-muted-foreground">{result.processedData.headline}</p>
                  )}
                  {result.processedData.location && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="h-4 w-4" />
                      {result.processedData.location}
                    </div>
                  )}
                </div>

                {/* About */}
                {result.processedData.about && (
                  <div>
                    <h4 className="font-semibold mb-2">About</h4>
                    <p className="text-sm">{result.processedData.about}</p>
                  </div>
                )}

                {/* Skills */}
                {result.processedData.skills && result.processedData.skills.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2">Skills</h4>
                    <div className="flex flex-wrap gap-2">
                      {result.processedData.skills.map((skill, index) => (
                        <Badge key={index} variant="secondary">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Experience */}
                {result.processedData.experience && result.processedData.experience.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <Briefcase className="h-4 w-4" />
                      Experience
                    </h4>
                    <div className="space-y-3">
                      {result.processedData.experience.map((exp, index) => (
                        <div key={index} className="border-l-2 border-muted pl-4">
                          <div className="flex flex-col">
                            {exp.title && <span className="font-medium">{exp.title}</span>}
                            {exp.company && <span className="text-muted-foreground">{exp.company}</span>}
                            {exp.duration && <span className="text-sm text-muted-foreground">{exp.duration}</span>}
                            {exp.description && <p className="text-sm mt-2">{exp.description}</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education */}
                {result.processedData.education && result.processedData.education.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2">Education</h4>
                    <div className="space-y-2">
                      {result.processedData.education.map((edu, index) => (
                        <div key={index} className="border-l-2 border-muted pl-4">
                          <div className="flex flex-col">
                            {edu.school && <span className="font-medium">{edu.school}</span>}
                            {edu.degree && <span className="text-muted-foreground">{edu.degree}</span>}
                            {edu.field && <span className="text-sm text-muted-foreground">{edu.field}</span>}
                            {edu.duration && <span className="text-sm text-muted-foreground">{edu.duration}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-destructive">Scraping Failed</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  {result.message || result.error || 'Unknown error occurred'}
                </p>
              </CardContent>
            </Card>
          )}

          {/* Raw Data (for debugging) */}
          {result.rawData && (
            <Card>
              <CardHeader>
                <CardTitle>Raw ScrapingDog Data</CardTitle>
                <CardDescription>
                  Raw data returned from ScrapingDog API (for debugging)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <pre className="bg-muted p-4 rounded-lg overflow-auto max-h-60 text-xs">
                  {JSON.stringify(result.rawData, null, 2)}
                </pre>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};