import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, Upload } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface ProgressRecoveryIndicatorProps {
  isRecovering: boolean;
  hasRecovered: boolean;
  filesNeedReupload?: boolean;
  onRetryUpload?: () => void;
}

export const ProgressRecoveryIndicator = ({ 
  isRecovering, 
  hasRecovered, 
  filesNeedReupload,
  onRetryUpload 
}: ProgressRecoveryIndicatorProps) => {
  const [showRecoveryMessage, setShowRecoveryMessage] = useState(false);

  useEffect(() => {
    if (hasRecovered) {
      setShowRecoveryMessage(true);
      const timer = setTimeout(() => setShowRecoveryMessage(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [hasRecovered]);

  if (isRecovering) {
    return (
      <Alert className="mb-4 border-primary bg-primary/5">
        <CheckCircle className="h-4 w-4 animate-pulse" />
        <AlertDescription>
          <div className="flex items-center justify-between">
            <span>Recovering your previous progress...</span>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  if (showRecoveryMessage) {
    return (
      <Alert className="mb-4 border-success bg-success/10">
        <CheckCircle className="h-4 w-4" />
        <AlertDescription>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Progress successfully recovered!</p>
              {filesNeedReupload && (
                <p className="text-sm text-muted-foreground mt-1">
                  Note: You'll need to re-upload your files to continue processing.
                </p>
              )}
            </div>
            {filesNeedReupload && onRetryUpload && (
              <Button size="sm" variant="outline" onClick={onRetryUpload}>
                <Upload className="h-4 w-4 mr-2" />
                Re-upload Files
              </Button>
            )}
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  return null;
};