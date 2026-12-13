import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SourceBadge, SOURCE_META, type SourceType } from "@/components/SourceBadge";
import { useToast } from "@/hooks/use-toast";
import { FolderOpen, FileText, Image as ImageIcon, Eye, Download, Trash2, Loader2 } from "lucide-react";

const BUCKET = "employee-documents";

interface DocFile {
  path: string;
  name: string;
  folder: SourceType | string;
  size: number;
  updatedAt: string | null;
  mimetype: string | null;
}

interface DocumentsPanelProps {
  userId: string;
  /** Compact mode hides the card chrome (for dialogs) */
  compact?: boolean;
  /** Allow deleting files (employee viewing own folder) */
  canDelete?: boolean;
}

const formatSize = (bytes: number) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

// Strip the "<timestamp>-" prefix added on upload
const displayName = (name: string) => name.replace(/^\d{10,}-(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-)?/i, "");

/** Lists every original document stored in an employee's folder (CV and supporting documents) with preview & download. */
export const DocumentsPanel = ({ userId, compact = false, canDelete = false }: DocumentsPanelProps) => {
  const [files, setFiles] = useState<DocFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    const { data: folders, error } = await supabase.storage.from(BUCKET).list(userId);
    if (error) {
      console.error("DocumentsPanel: failed to list folder", error);
      setFiles([]);
      setLoading(false);
      return;
    }
    const all: DocFile[] = [];
    for (const folder of folders || []) {
      // Skip stray files at the root; documents are grouped by source sub-folder
      if (folder.id) continue;
      const { data: items } = await supabase.storage.from(BUCKET).list(`${userId}/${folder.name}`, {
        sortBy: { column: "created_at", order: "desc" },
      });
      for (const f of items || []) {
        if (!f.id) continue;
        all.push({
          path: `${userId}/${folder.name}/${f.name}`,
          name: f.name,
          folder: folder.name,
          size: (f.metadata as any)?.size ?? 0,
          updatedAt: f.updated_at || f.created_at || null,
          mimetype: (f.metadata as any)?.mimetype ?? null,
        });
      }
    }
    all.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    setFiles(all);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const open = async (file: DocFile, download = false) => {
    setBusy(file.path);
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(file.path, 60 * 10, download ? { download: displayName(file.name) } : undefined);
    setBusy(null);
    if (error || !data?.signedUrl) {
      toast({ title: "Could not open document", description: error?.message, variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const remove = async (file: DocFile) => {
    if (!confirm(`Delete "${displayName(file.name)}" from your documents folder?`)) return;
    setBusy(file.path);
    const { error } = await supabase.storage.from(BUCKET).remove([file.path]);
    setBusy(null);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Document deleted" });
    load();
  };

  const body = loading ? (
    <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading documents…</p>
  ) : files.length === 0 ? (
    <p className="text-sm text-muted-foreground">No documents in this folder yet. Your CV and optional supporting documents uploaded during intake are stored here.</p>
  ) : (
    <ul className="space-y-2">
      {files.map((f) => {
        const isImage = (f.mimetype || "").startsWith("image/");
        const meta = SOURCE_META[f.folder as SourceType];
        return (
          <li key={f.path} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
            <div className="flex min-w-0 items-center gap-3">
              {isImage ? <ImageIcon className="h-5 w-5 shrink-0 text-primary" /> : <FileText className="h-5 w-5 shrink-0 text-primary" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{displayName(f.name)}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {meta ? <SourceBadge source={f.folder as SourceType} /> : <span>{f.folder === "supporting" ? "Supporting document" : f.folder}</span>}
                  {f.size ? <span>{formatSize(f.size)}</span> : null}
                  {f.updatedAt && <span>· {new Date(f.updatedAt).toLocaleString()}</span>}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" className="h-8" disabled={busy === f.path} onClick={() => open(f)}>
                <Eye className="mr-1 h-3.5 w-3.5" /> View
              </Button>
              <Button variant="ghost" size="sm" className="h-8" disabled={busy === f.path} onClick={() => open(f, true)}>
                <Download className="h-3.5 w-3.5" />
              </Button>
              {canDelete && (
                <Button variant="ghost" size="sm" className="h-8 text-destructive hover:text-destructive" disabled={busy === f.path} onClick={() => remove(f)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  if (compact) return <div>{body}</div>;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FolderOpen className="h-5 w-5 text-primary" />
          Documents Folder
        </CardTitle>
        <CardDescription>Your CV and optional supporting documents are kept in a private, per-employee folder</CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
};
