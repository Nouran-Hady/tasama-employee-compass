import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { SourceBadge, SOURCE_META, type SourceType } from "@/components/SourceBadge";
import { ChevronDown, Database } from "lucide-react";

interface SourceRow {
  id: string;
  source_type: SourceType;
  file_name: string | null;
  raw_text: string | null;
  raw_json: any;
  parsed_json: any;
  captured_at: string;
}

interface SourcesPanelProps {
  userId: string;
  /** Compact mode hides the card chrome (for dialogs) */
  compact?: boolean;
}

/** Lists the raw sources in a user's data pool (CV, ID, LinkedIn) with expandable evidence. */
export const SourcesPanel = ({ userId, compact = false }: SourcesPanelProps) => {
  const [rows, setRows] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('employee_sources')
        .select('id, source_type, file_name, raw_text, raw_json, parsed_json, captured_at')
        .eq('user_id', userId)
        .order('captured_at', { ascending: false });
      if (!cancelled) {
        if (error) console.error('SourcesPanel: failed to load sources', error);
        setRows((data as SourceRow[]) || []);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const body = loading ? (
    <p className="text-sm text-muted-foreground">Loading sources…</p>
  ) : rows.length === 0 ? (
    <p className="text-sm text-muted-foreground">No sources in the data pool yet. Run the employee intake to add a CV, optional supporting documents, or LinkedIn profile.</p>
  ) : (
    <ul className="space-y-3">
      {rows.map((r) => {
        const meta = SOURCE_META[r.source_type] || SOURCE_META.derived;
        const facts = r.parsed_json && typeof r.parsed_json === 'object' ? Object.keys(r.parsed_json).length : 0;
        return (
          <li key={r.id} className="rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <SourceBadge source={r.source_type} />
                <span className="text-sm font-medium">{meta.label}</span>
                {r.file_name && <span className="truncate text-xs text-muted-foreground">· {r.file_name}</span>}
              </div>
              <span className="text-xs text-muted-foreground">
                {facts} fact{facts === 1 ? '' : 's'} · captured {new Date(r.captured_at).toLocaleString()}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {r.parsed_json && (
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 text-xs">
                      Extracted facts <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <pre className="mt-2 max-h-72 overflow-auto rounded border bg-muted/40 p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {JSON.stringify(r.parsed_json, null, 2)}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
              )}
              {(r.raw_text || r.raw_json) && (
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 text-xs">
                      Raw evidence <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <pre className="mt-2 max-h-72 overflow-auto rounded border bg-muted/40 p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">
                      {r.raw_text || JSON.stringify(r.raw_json, null, 2)}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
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
          <Database className="h-5 w-5 text-primary" />
          Data Pool Sources
        </CardTitle>
        <CardDescription>The raw documents and profiles every field on this page was filled from</CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
};
