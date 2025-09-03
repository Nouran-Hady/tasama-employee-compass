import { AlertCircle, CheckCircle, AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { validateStructuredData, getDataCompleteness } from '@/utils/dataValidation';

interface DataValidationDisplayProps {
  data: any;
  showCompleteness?: boolean;
}

export const DataValidationDisplay = ({ 
  data, 
  showCompleteness = true 
}: DataValidationDisplayProps) => {
  if (!data) return null;

  const validation = validateStructuredData(data);
  const completeness = showCompleteness ? getDataCompleteness(data) : null;

  return (
    <div className="space-y-4">
      {/* Data Completeness */}
      {completeness && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Profile Completeness</span>
            <Badge variant={completeness.percentage >= 80 ? 'default' : 'secondary'}>
              {completeness.percentage}%
            </Badge>
          </div>
          <Progress value={completeness.percentage} className="h-2" />
          {completeness.missingFields.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Missing: {completeness.missingFields.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Validation Errors */}
      {validation.errors.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <div className="font-medium mb-1">Data Issues Found:</div>
            <ul className="list-disc list-inside space-y-1">
              {validation.errors.map((error, index) => (
                <li key={index} className="text-sm">{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Validation Warnings */}
      {validation.warnings.length > 0 && (
        <Alert className="border-warning bg-warning/10">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <div className="font-medium mb-1">Data Warnings:</div>
            <ul className="list-disc list-inside space-y-1">
              {validation.warnings.slice(0, 3).map((warning, index) => (
                <li key={index} className="text-sm">{warning}</li>
              ))}
              {validation.warnings.length > 3 && (
                <li className="text-sm">...and {validation.warnings.length - 3} more</li>
              )}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Success State */}
      {validation.isValid && validation.warnings.length === 0 && (
        <Alert className="border-success bg-success/10">
          <CheckCircle className="h-4 w-4" />
          <AlertDescription>
            <div className="font-medium">Data looks great!</div>
            <p className="text-sm">All required information is present and valid.</p>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
};