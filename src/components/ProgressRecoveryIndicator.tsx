import { AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface ProgressRecoveryIndicatorProps {
  isRecovering: boolean;
  hasRecovered: boolean;
  hasFileReferences?: boolean;
}

export const ProgressRecoveryIndicator = ({ 
  isRecovering, 
  hasRecovered, 
  hasFileReferences 
}: ProgressRecoveryIndicatorProps) => {
  if (isRecovering) {
    return (
      <Alert className="mb-4 border-blue-200 bg-blue-50">
        <Clock className="h-4 w-4 animate-spin" />
        <AlertDescription>
          Recovering your progress...
        </AlertDescription>
      </Alert>
    );
  }

  if (hasRecovered && hasFileReferences) {
    return (
      <Alert className="mb-4 border-orange-200 bg-orange-50">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          Progress recovered! Please re-select your uploaded files to continue.
        </AlertDescription>
      </Alert>
    );
  }

  if (hasRecovered) {
    return (
      <Alert className="mb-4 border-green-200 bg-green-50">
        <CheckCircle className="h-4 w-4" />
        <AlertDescription>
          Your progress has been successfully restored.
        </AlertDescription>
      </Alert>
    );
  }

  return null;
};