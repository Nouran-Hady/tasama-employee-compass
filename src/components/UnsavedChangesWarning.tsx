import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface UnsavedChangesWarningProps {
  hasUnsavedChanges: boolean;
  onSave?: () => void;
  onDiscard?: () => void;
  lastAutoSave?: Date | null;
}

export const UnsavedChangesWarning = ({ 
  hasUnsavedChanges, 
  onSave, 
  onDiscard,
  lastAutoSave 
}: UnsavedChangesWarningProps) => {
  // Warn user before leaving the page
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
      return event.returnValue;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  if (!hasUnsavedChanges) {
    return null;
  }

  return (
    <Alert className="mb-4 border-warning bg-warning/10">
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription className="flex items-center justify-between">
        <div>
          <p className="font-medium">You have unsaved changes</p>
          {lastAutoSave && (
            <p className="text-sm text-muted-foreground">
              Last auto-saved: {lastAutoSave.toLocaleTimeString()}
            </p>
          )}
        </div>
        <div className="flex gap-2 ml-4">
          {onSave && (
            <Button size="sm" variant="outline" onClick={onSave}>
              Save Now
            </Button>
          )}
          {onDiscard && (
            <Button size="sm" variant="ghost" onClick={onDiscard}>
              Discard
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
};