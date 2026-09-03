// Deterministic link harvesting. Finds every URL / handle-style link in raw
// text (CV OCR, LinkedIn JSON, user input) so nothing the user provided is lost,
// regardless of whether the AI extraction happened to copy it.

export type LinkKind = 'linkedin' | 'github' | 'gitlab' | 'behance' | 'dribbble' | 'portfolio' | 'twitter' | 'medium' | 'kaggle' | 'stackoverflow' | 'youtube' | 'other';

export interface HarvestedLink {
  url: string;   // normalised, always https://
  kind: LinkKind;
  label: string; // human label, e.g. "GitHub"
}

const KIND_RULES: Array<{ re: RegExp; kind: LinkKind; label: string }> = [
  { re: /(^|\.)linkedin\.com$/i, kind: 'linkedin', label: 'LinkedIn' },
  { re: /(^|\.)github\.com$|(^|\.)github\.io$/i, kind: 'github', label: 'GitHub' },
  { re: /(^|\.)gitlab\.com$/i, kind: 'gitlab', label: 'GitLab' },
  { re: /(^|\.)behance\.net$/i, kind: 'behance', label: 'Behance' },
  { re: /(^|\.)dribbble\.com$/i, kind: 'dribbble', label: 'Dribbble' },
  { re: /(^|\.)(twitter|x)\.com$/i, kind: 'twitter', label: 'X / Twitter' },
  { re: /(^|\.)medium\.com$/i, kind: 'medium', label: 'Medium' },
  { re: /(^|\.)kaggle\.com$/i, kind: 'kaggle', label: 'Kaggle' },
  { re: /(^|\.)stackoverflow\.com$/i, kind: 'stackoverflow', label: 'Stack Overflow' },
  { re: /(^|\.)(youtube\.com|youtu\.be)$/i, kind: 'youtube', label: 'YouTube' },
];

const IGNORED_HOSTS = /(^|\.)(w3\.org|schema\.org|microsoft\.com|adobe\.com|google\.com|googleapis\.com|gstatic\.com|licdn\.com|linkedin\.com\/help)$/i;

// Matches full URLs and bare "domain.tld/path" strings that OCR usually produces.
const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"'()\[\]{}]+|(?<![\w@.])(?:[a-z0-9-]+\.)+(?:com|net|org|io|dev|me|ai|app|co|edu|eg|ly|be|tech|design|xyz|info)(?:\/[^\s<>"'()\[\]{}]*)?/gi;

export function classifyUrl(url: string): { kind: LinkKind; label: string } {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    for (const r of KIND_RULES) if (r.re.test(host)) return { kind: r.kind, label: r.label };
    return { kind: 'portfolio', label: 'Website / Portfolio' };
  } catch {
    return { kind: 'other', label: 'Link' };
  }
}

export function normaliseUrl(raw: string): string | null {
  let s = String(raw || '').trim()
    // OCR often glues punctuation or bidi marks to the end
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/[.,;:!?)\]}>'"]+$/g, '');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase();
    if (!host.includes('.') || IGNORED_HOSTS.test(host)) return null;
    // Bare domains with no path are only useful for portfolio-style sites, not for socials
    const cls = classifyUrl(u.toString());
    if (cls.kind !== 'portfolio' && cls.kind !== 'other' && (u.pathname === '/' || u.pathname === '')) return null;
    u.hash = '';
    u.hostname = host;
    let out = u.toString();
    if (out.endsWith('/') && u.pathname !== '/') out = out.slice(0, -1);
    if (u.pathname === '/' && !u.search) out = out.replace(/\/$/, '');
    return out;
  } catch {
    return null;
  }
}

/** Harvest every link from free text (CV OCR, JSON dumps, etc.) */
export function harvestLinks(text: string | null | undefined, extra: Array<string | undefined | null> = []): HarvestedLink[] {
  const found = new Map<string, HarvestedLink>();
  const add = (raw: string) => {
    const url = normaliseUrl(raw);
    if (!url) return;
    const key = url.toLowerCase().replace(/^https:\/\/www\./, 'https://').replace(/\/$/, '');
    if (found.has(key)) return;
    found.set(key, { url, ...classifyUrl(url) });
  };
  for (const e of extra) if (e) add(e);
  if (text) {
    // Handle "linkedin.com/in/ name" split by OCR spaces → keep as-is; just scan tokens
    for (const m of text.matchAll(URL_RE)) add(m[0]);
    // Handle-style mentions without a domain: "GitHub: nouran-hady", "github.com/ nouran"
    for (const m of text.matchAll(/github(?:\.com)?\s*[:\/]\s*@?([A-Za-z0-9-]{2,39})\b/gi)) add(`https://github.com/${m[1]}`);
    for (const m of text.matchAll(/linkedin(?:\.com)?(?:\/in)?\s*[:\/]\s*@?([A-Za-z0-9%_-]{3,100})\b/gi)) {
      if (!/^in$/i.test(m[1])) add(`https://www.linkedin.com/in/${m[1]}`);
    }
  }
  return [...found.values()];
}

export function mergeLinks(...lists: Array<HarvestedLink[] | undefined>): HarvestedLink[] {
  const out = new Map<string, HarvestedLink>();
  for (const l of lists) for (const x of l || []) {
    const k = x.url.toLowerCase().replace(/^https:\/\/www\./, 'https://').replace(/\/$/, '');
    if (!out.has(k)) out.set(k, x);
  }
  return [...out.values()];
}
