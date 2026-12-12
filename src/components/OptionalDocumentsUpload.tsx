import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FileText, Upload, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { MAX_SUPPORTING_DOCUMENTS, validateDocument } from '@/lib/document-upload';

export function OptionalDocumentsUpload({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const select = (selected: FileList | null) => {
    const added = Array.from(selected || []);
    if (files.length + added.length > MAX_SUPPORTING_DOCUMENTS) {
      toast({ title: 'Too many documents', description: 'Choose up to 5 supporting documents per processing run.', variant: 'destructive' });
      return;
    }
    for (const file of added) {
      const error = validateDocument(file);
      if (error) { toast({ title: 'Invalid document', description: `${file.name}: ${error}`, variant: 'destructive' }); return; }
    }
    onChange([...files, ...added]);
  };
  return <div className="space-y-4">
    <Label htmlFor="supporting-documents" className="text-base font-medium">Supporting documents (optional)</Label>
    <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 space-y-4">
      <div className="text-center space-y-2">
        <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
        <p className="text-sm text-muted-foreground">Add certificates, education records, or other supporting documents. AI reads them to help fill your profile, and originals are saved in your private documents folder.</p>
        <Button variant="outline" onClick={() => input.current?.click()} disabled={files.length >= MAX_SUPPORTING_DOCUMENTS}>Add supporting documents</Button>
        <p className="text-xs text-muted-foreground">Optional · Up to 5 files · PDF, JPG, PNG · 10MB each</p>
      </div>
      <input id="supporting-documents" ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={e => { select(e.target.files); e.target.value = ''; }} />
      {files.length > 0 && <ul className="space-y-2">{files.map((file, i) => <li key={`${file.name}-${i}`} className="flex items-center gap-2 min-w-0">
        <FileText className="h-4 w-4 shrink-0" /><span className="text-sm min-w-0 flex-1 break-all">{file.name}</span>
        <Button variant="ghost" size="sm" aria-label={`Remove ${file.name}`} onClick={() => onChange(files.filter((_, index) => index !== i))}><X className="h-4 w-4" /></Button>
      </li>)}</ul>}
    </div>
  </div>;
}
