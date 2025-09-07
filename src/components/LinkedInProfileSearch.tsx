import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Linkedin, Search, User } from 'lucide-react';
import { useLinkedInAuth } from '@/hooks/useLinkedInAuth';
import { useToast } from '@/components/ui/use-toast';

interface LinkedInProfileSearchProps {
  onProfileFound?: (profileData: any) => void;
  onConnected?: (profileData: any) => void;
}

export const LinkedInProfileSearch = ({ onProfileFound, onConnected }: LinkedInProfileSearchProps) => {
  const [linkedInUrl, setLinkedInUrl] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const { toast } = useToast();
  const { 
    isConnecting, 
    isConnected, 
    linkedInProfile, 
    connectLinkedIn, 
    disconnectLinkedIn 
  } = useLinkedInAuth();

  const handleUrlSearch = async () => {
    if (!linkedInUrl.trim()) {
      toast({
        title: "URL Required",
        description: "Please enter a LinkedIn profile URL to search.",
        variant: "destructive",
      });
      return;
    }

    // Validate LinkedIn URL format
    const linkedInPattern = /^https?:\/\/(www\.)?linkedin\.com\/in\/[\w-]+\/?$/;
    if (!linkedInPattern.test(linkedInUrl.trim())) {
      toast({
        title: "Invalid URL",
        description: "Please enter a valid LinkedIn profile URL (e.g., https://linkedin.com/in/username).",
        variant: "destructive",
      });
      return;
    }

    setIsSearching(true);
    
    try {
      // Extract username from URL
      const urlParts = linkedInUrl.trim().split('/');
      const username = urlParts[urlParts.length - 1] || urlParts[urlParts.length - 2];
      
      const mockProfileData = {
        name: "Profile from " + username,
        headline: "Professional from LinkedIn",
        profile_url: linkedInUrl.trim(),
        source: 'url_search'
      };
      
      toast({
        title: "Profile Found",
        description: `Found LinkedIn profile for ${username}. You can now search manually on LinkedIn with your account.`,
      });

      onProfileFound?.(mockProfileData);
      
    } catch (error) {
      toast({
        title: "Search Failed",
        description: "Unable to process the LinkedIn URL. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSearching(false);
    }
  };

  const handleConnect = async () => {
    try {
      await connectLinkedIn();
      if (linkedInProfile) {
        onConnected?.(linkedInProfile);
      }
    } catch (error) {
      toast({
        title: "Connection Failed",
        description: "Failed to connect to LinkedIn. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center mb-8">
        <Linkedin className="h-16 w-16 text-primary mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">LinkedIn Profile Search</h2>
        <p className="text-muted-foreground">
          Search for LinkedIn profiles by URL or connect your account to search by name
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* URL Search Option */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="h-5 w-5" />
              Search by URL
            </CardTitle>
            <CardDescription>
              Enter a LinkedIn profile URL to extract information
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="linkedin-url">LinkedIn Profile URL</Label>
              <Input
                id="linkedin-url"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={linkedInUrl}
                onChange={(e) => setLinkedInUrl(e.target.value)}
                className="w-full"
              />
            </div>
            <Button 
              onClick={handleUrlSearch}
              disabled={isSearching || !linkedInUrl.trim()}
              className="w-full"
            >
              {isSearching ? (
                <>
                  <Search className="h-4 w-4 mr-2 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4 mr-2" />
                  Search Profile
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground">
              This will help you identify the profile to search manually on LinkedIn
            </p>
          </CardContent>
        </Card>

        {/* Connect Option */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Connect Your Account
            </CardTitle>
            <CardDescription>
              Connect your LinkedIn account to search by name
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isConnected ? (
              <>
                <div className="text-center py-4">
                  <Linkedin className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Connect your LinkedIn account to use your network for searching
                  </p>
                </div>
                <Button 
                  onClick={handleConnect}
                  disabled={isConnecting}
                  className="w-full"
                  variant="outline"
                >
                  {isConnecting ? (
                    <>
                      <Linkedin className="h-4 w-4 mr-2 animate-pulse" />
                      Connecting...
                    </>
                  ) : (
                    <>
                      <Linkedin className="h-4 w-4 mr-2" />
                      Connect LinkedIn
                    </>
                  )}
                </Button>
              </>
            ) : (
              <>
                <div className="text-center py-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
                    <User className="h-6 w-6 text-primary" />
                  </div>
                  <p className="font-medium">{linkedInProfile?.name || 'Connected'}</p>
                  <p className="text-sm text-muted-foreground">
                    LinkedIn account connected
                  </p>
                </div>
                <div className="space-y-2">
                  <Button 
                    onClick={() => onConnected?.(linkedInProfile)}
                    className="w-full"
                  >
                    Use Connected Profile
                  </Button>
                  <Button 
                    onClick={disconnectLinkedIn}
                    variant="outline"
                    size="sm"
                    className="w-full"
                  >
                    Disconnect
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Separator className="my-6" />

      <div className="bg-muted/50 rounded-lg p-4">
        <h3 className="font-semibold mb-2">How it works:</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p><strong>URL Search:</strong> Enter a LinkedIn profile URL to identify the profile you want to search for manually.</p>
          <p><strong>Connect Account:</strong> Use your own LinkedIn account to search for profiles by name through LinkedIn's interface.</p>
          <p className="text-xs mt-3 p-2 bg-background rounded border">
            <strong>Note:</strong> Due to LinkedIn's privacy policies, this tool helps you identify profiles to search manually rather than automatically extracting data.
          </p>
        </div>
      </div>
    </div>
  );
};