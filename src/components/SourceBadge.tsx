import { Badge } from "@/components/ui/badge";
import { FileText, CreditCard, Linkedin, Cpu, UserCog } from "lucide-react";

export type SourceType = 'cv' | 'id_front' | 'id_back' | 'linkedin' | 'supporting' | 'derived' | 'system';

export interface FieldProvenance {
  source: SourceType;
  alternatives?: Array<{ source: SourceType; value: string }>;
}
export type FieldSources = Record<string, FieldProvenance>;

export const SOURCE_META: Record<SourceType, { label: string; short: string; Icon: typeof FileText; className: string }> = {
  cv: { label: 'CV / Resume', short: 'CV', Icon: FileText, className: 'bg-primary/10 text-primary border-primary/20' },
  id_front: { label: 'National ID (front)', short: 'ID', Icon: CreditCard, className: 'bg-accent text-accent-foreground border-border' },
  id_back: { label: 'National ID (back)', short: 'ID', Icon: CreditCard, className: 'bg-accent text-accent-foreground border-border' },
  linkedin: { label: 'LinkedIn', short: 'LinkedIn', Icon: Linkedin, className: 'bg-secondary text-secondary-foreground border-border' },
  supporting: { label: 'Supporting documents', short: 'Document', Icon: FileText, className: 'bg-primary/10 text-primary border-primary/20' },
  derived: { label: 'Calculated', short: 'Calc', Icon: Cpu, className: 'bg-muted text-muted-foreground border-border' },
  system: { label: 'Account', short: 'Account', Icon: UserCog, className: 'bg-muted text-muted-foreground border-border' },
};

export const SourceBadge = ({ source, className = '' }: { source: SourceType; className?: string }) => {
  const meta = SOURCE_META[source] || SOURCE_META.derived;
  const Icon = meta.Icon;
  return (
    <Badge
      variant="outline"
      title={`From ${meta.label}`}
      className={`h-5 gap-1 px-1.5 text-[10px] font-medium leading-none ${meta.className} ${className}`}
    >
      <Icon className="h-3 w-3" />
      {meta.short}
    </Badge>
  );
};
