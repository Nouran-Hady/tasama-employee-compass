import type { SourceFacts } from './source-extract.ts';
export interface SupportingDocument {
  name: string;
  storage_path: string;
  raw_text: string;
  facts: SourceFacts;
}
/** Keep scalars from the first document; union arrays and merge nested address fields. */
export function mergeSupportingFacts(documents: SupportingDocument[]): SourceFacts {
  const merged: Record<string, unknown> = {};
  for (const doc of documents) {
    for (const [key, value] of Object.entries(doc.facts || {})) {
      if (Array.isArray(value)) {
        const old = Array.isArray(merged[key]) ? merged[key] as unknown[] : [];
        merged[key] = [...new Map([...old, ...value].map(item => [JSON.stringify(item), item])).values()];
      } else if (value && typeof value === 'object') {
        merged[key] = { ...value, ...(merged[key] as object || {}) };
      } else if (value && !merged[key]) merged[key] = value;
    }
  }
  return merged;
}
