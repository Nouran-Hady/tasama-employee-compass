import { Button } from "@/components/ui/button";
import { Linkedin, CheckCircle, X, Clock } from "lucide-react";

interface LinkedInConnectionStatusProps {
  isConnected: boolean;
  isConnecting: boolean;
  linkedInProfile: any;
  onConnect: () => void;
  onDisconnect: () => void;
  disabled?: boolean;
}

export const LinkedInConnectionStatus = ({
  isConnected,
  isConnecting,
  linkedInProfile,
  onConnect,
  onDisconnect,
  disabled = false
}: LinkedInConnectionStatusProps) => {
  if (isConnected && linkedInProfile) {
    return (
      <div className="bg-green-50 dark:bg-green-900/20 p-6 rounded-lg border border-green-200 dark:border-green-800">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <div className="h-12 w-12 bg-green-600 rounded-full flex items-center justify-center">
              <Linkedin className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-green-800 dark:text-green-200">
                {linkedInProfile.localizedFirstName} {linkedInProfile.localizedLastName}
              </h3>
              <p className="text-sm text-green-600 dark:text-green-400">
                {linkedInProfile.headline || 'LinkedIn Profile Connected'}
              </p>
              {linkedInProfile.email && (
                <p className="text-xs text-green-600 dark:text-green-400">
                  {linkedInProfile.email}
                </p>
              )}
            </div>
          </div>
          <CheckCircle className="h-6 w-6 text-green-600" />
        </div>
        
        <div className="space-y-2 text-sm text-green-700 dark:text-green-300 mb-4">
          <p className="flex items-center">
            <CheckCircle className="h-4 w-4 mr-2" />
            Professional information imported
          </p>
          <p className="flex items-center">
            <CheckCircle className="h-4 w-4 mr-2" />
            Profile data will enhance your application
          </p>
        </div>
        
        <Button
          variant="outline"
          size="sm"
          onClick={onDisconnect}
          className="text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-900/20"
        >
          <X className="h-4 w-4 mr-2" />
          Disconnect LinkedIn
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-muted p-6 rounded-lg border-2 border-dashed border-muted-foreground/30 text-center">
      <Linkedin className="h-12 w-12 text-blue-600 mx-auto mb-4" />
      <h3 className="text-lg font-semibold mb-2">Connect Your LinkedIn Profile</h3>
      <p className="text-sm text-muted-foreground mb-6">
        Enhance your profile by connecting your LinkedIn account. This helps us gather additional professional information and skills.
      </p>
      
      <Button
        onClick={onConnect}
        disabled={isConnecting || disabled}
        className="bg-blue-600 hover:bg-blue-700 text-white"
      >
        {isConnecting ? (
          <>
            <Clock className="h-4 w-4 mr-2 animate-spin" />
            Connecting...
          </>
        ) : (
          <>
            <Linkedin className="h-4 w-4 mr-2" />
            Connect LinkedIn
          </>
        )}
      </Button>
      
      <p className="text-xs text-muted-foreground mt-4">
        This step is optional but helps us create a more complete profile
      </p>
    </div>
  );
};