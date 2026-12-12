// Pure field resolver: takes the per-user data pool (facts per source) and
// fills the profile shape using an explicit priority table per field.
// No AI, no I/O — deterministic and unit-testable.

import type { SourceFacts, SourceType, CareerEntry } from './source-extract.ts';
import { isEmpty } from './source-extract.ts';

export type DataPool = Partial<Record<SourceType, SourceFacts>>;

export interface FieldProvenance {
  source: SourceType | 'system' | 'derived';
  alternatives?: Array<{ source: SourceType | 'derived'; value: string }>;
}
export type FieldSources = Record<string, FieldProvenance>;

export interface ResolveOptions {
  username?: string | null;
  linkedinUrl?: string | null;
}

export interface ResolveResult {
  structuredData: Record<string, any>;
  fieldSources: FieldSources;
}

const NP = 'Not Provided';

// Priority tables: first source with a value wins; the rest become alternatives.
const P = {
  identity: ['id_front', 'cv', 'linkedin'] as SourceType[],
  professional: ['linkedin', 'cv', 'id_back'] as SourceType[],
  cvFirst: ['cv', 'linkedin', 'supporting'] as SourceType[],
  contact: ['cv', 'linkedin', 'id_front'] as SourceType[],
  personal: ['id_back', 'cv', 'linkedin'] as SourceType[],
};

export function resolveProfile(pool: DataPool, opts: ResolveOptions = {}): ResolveResult {
  const fs: FieldSources = {};
  const get = (s: SourceType) => pool[s] || {};

  // Generic scalar picker
  const pick = (
    path: string,
    priority: SourceType[],
    reader: (f: SourceFacts) => string | undefined,
  ): string => {
    const candidates: Array<{ source: SourceType; value: string }> = [];
    for (const s of [...priority, ...(!priority.includes('supporting') ? ['supporting' as SourceType] : [])]) {
      const v = reader(get(s));
      if (!isEmpty(v)) candidates.push({ source: s, value: String(v).trim() });
    }
    if (candidates.length === 0) return NP;
    const [winner, ...rest] = candidates;
    const seen = new Set([norm(winner.value)]);
    const alternatives = rest.filter((c) => {
      const n = norm(c.value);
      if (seen.has(n)) return false;
      seen.add(n);
      return true;
    });
    fs[path] = { source: winner.source, ...(alternatives.length ? { alternatives } : {}) };
    return winner.value;
  };

  const firstName = (f: SourceFacts) => f.names?.[0];

  // ---------- Identity & Contact ----------
  const idFacts = get('id_front');
  const legalName = pick('Identity & Contact.Full legal name', P.identity, firstName);
  const preferredName = pick('Identity & Contact.Preferred name', ['linkedin', 'cv'], (f) => f.preferred_name || f.names?.[0]);

  const dob = pick('Identity & Contact.Date of birth', ['id_front', 'cv', 'linkedin'], (f) => f.date_of_birth);
  let age = pick('Identity & Contact.Age', ['id_front', 'cv'], (f) => f.age);
  if (age === NP && dob !== NP) {
    const computed = ageFromDob(dob);
    if (computed !== null) { age = String(computed); fs['Identity & Contact.Age'] = { source: 'derived' }; }
  }

  const identity: Record<string, any> = {
    username: opts.username || '',
    linkedin_username: pick('Identity & Contact.linkedin_username', ['linkedin', 'cv'], (f) => f.linkedin_username || usernameFromUrl(f.linkedin_url)),
    national_id_name: isEmpty(idFacts.names?.[0]) ? NP : idFacts.names![0],
    cv_name: isEmpty(get('cv').names?.[0]) ? NP : get('cv').names![0],
    'Full legal name': legalName,
    'Preferred name': preferredName,
    'Date of birth': dob,
    Age: age,
    Nationality: pick('Identity & Contact.Nationality', P.identity, (f) => f.nationality),
    'National ID number & issuer': pick('Identity & Contact.National ID number & issuer', ['id_front', 'id_back', 'cv'], (f) => f.national_id),
    'National ID expiry': pick('Identity & Contact.National ID expiry', ['id_back', 'id_front'], (f) => f.national_id_expiry),
    Gender: pick('Identity & Contact.Gender', ['id_front', 'cv', 'linkedin'], (f) => f.gender),
    'Passport number & expiry': pick('Identity & Contact.Passport number & expiry', P.contact, (f) => f.passport),
    Email: {
      Personal: pick('Identity & Contact.Email.Personal', P.contact, (f) => f.emails?.find((e) => !isWorkEmail(e)) ),
      Work: pick('Identity & Contact.Email.Work', P.contact, (f) => f.emails?.find(isWorkEmail)),
    },
    Phone: pick('Identity & Contact.Phone', ['cv', 'linkedin'], (f) => f.phones?.find(isPlausiblePhone)),
    Address: {
      City: pick('Identity & Contact.Address.City', ['id_front', 'cv', 'linkedin'], (f) => f.address?.city),
      'Governorate/State': pick('Identity & Contact.Address.Governorate/State', ['id_front', 'cv', 'linkedin'], (f) => f.address?.governorate),
      Country: pick('Identity & Contact.Address.Country', ['id_front', 'cv', 'linkedin'], (f) => f.address?.country),
      'Postal Code': pick('Identity & Contact.Address.Postal Code', ['cv', 'linkedin'], (f) => f.address?.postal_code),
    },
  };
  if (identity.national_id_name !== NP) fs['Identity & Contact.national_id_name'] = { source: 'id_front' };
  if (identity.cv_name !== NP) fs['Identity & Contact.cv_name'] = { source: 'cv' };
  if (opts.username) fs['Identity & Contact.username'] = { source: 'system' };

  // ---------- Role & Employment ----------
  const careerAll = mergeCareer(pool, fs);
  const currentFromCareer = careerAll.find((c) => isCurrent(c['End date']));

  const role: Record<string, any> = {
    'Current job title': pick('Role & Employment.Current job title', P.professional, (f) => f.current_title || titleFromHeadline(f.headline)),
    Department: pick('Role & Employment.Department', P.cvFirst, (f) => f.department),
    Manager: NP,
    'Employment type': pick('Role & Employment.Employment type', P.cvFirst, (f) => f.employment_type),
    'Start date': pick('Role & Employment.Start date', P.professional, (f) => f.start_date),
    'Probation end date': NP,
    'Work location': pick('Role & Employment.Work location', P.professional, (f) => f.work_location),
    Shift: NP,
    'Work eligibility / visa status': NP,
  };
  if (role['Current job title'] === NP && currentFromCareer?.Title) {
    role['Current job title'] = currentFromCareer.Title;
    fs['Role & Employment.Current job title'] = { source: 'derived' };
  }
  if (role['Start date'] === NP && currentFromCareer?.['Start date']) {
    role['Start date'] = currentFromCareer['Start date'];
    fs['Role & Employment.Start date'] = { source: 'derived' };
  }
  const currentCompany = pick('Role & Employment.Current company', P.professional, (f) => f.current_company) ;
  if (currentCompany !== NP) role['Current company'] = currentCompany;

  // ---------- Education, skills, links ----------
  const degrees = mergeList(pool, fs, 'Education & Credentials.Degrees', P.cvFirst, (f) => f.degrees, (d) => norm(`${d.Institution}|${d.Major}|${d.Level}`));
  const certs = mergeList(pool, fs, 'Education & Credentials.Certifications', P.cvFirst, (f) => f.certifications, (c) => norm(c.Name));
  const licenses = mergeStrings(pool, fs, 'Education & Credentials.Licenses/Regulatory Registrations', P.cvFirst, (f) => f.licenses);

  const techSkills = mergeList(pool, fs, 'Skills & Tools.Technical skills', P.cvFirst, (f) => f.technical_skills, (s) => norm(s.Skill));
  const softSkills = mergeStrings(pool, fs, 'Skills & Tools.Business/Soft skills', P.cvFirst, (f) => f.soft_skills);
  const tools = mergeStrings(pool, fs, 'Skills & Tools.Tools used', P.cvFirst, (f) => f.tools);

  // Links: union of every harvested link across all sources, with provenance per URL.
  const allLinks: Array<{ url: string; kind: string; label: string; source: SourceType }> = [];
  const seenLinks = new Set<string>();
  const addLink = (l: { url: string; kind: string; label: string }, source: SourceType) => {
    const k = l.url.toLowerCase().replace(/^https:\/\/www\./, 'https://').replace(/\/$/, '');
    if (seenLinks.has(k)) return;
    seenLinks.add(k);
    allLinks.push({ ...l, source });
  };
  for (const s of ['linkedin', 'cv', 'id_front', 'id_back', 'supporting'] as SourceType[]) {
    for (const l of get(s).links || []) addLink(l, s);
    // Backwards compat with rows saved before the harvester existed
    for (const u of get(s).portfolio_links || []) if (/^https?:\/\//i.test(u)) addLink({ url: u, kind: 'portfolio', label: 'Website / Portfolio' }, s);
  }
  const userLinkedIn = opts.linkedinUrl?.trim();
  if (userLinkedIn && /^https?:\/\//i.test(userLinkedIn)) addLink({ url: userLinkedIn, kind: 'linkedin', label: 'LinkedIn' }, 'linkedin');
  if (allLinks.length) fs['Public Social/Professional.All links'] = { source: allLinks[0].source };

  const linkedinProfile = pick('Public Social/Professional.LinkedIn profile', ['linkedin', 'cv'], (f) => f.linkedin_url || f.links?.find((l) => l.kind === 'linkedin')?.url);
  const github = allLinks.find((l) => l.kind === 'github');
  if (github) fs['Public Social/Professional.GitHub'] = { source: github.source };
  const portfolio = mergeStrings(pool, fs, 'Public Social/Professional.GitHub/Portfolio/Behance', P.cvFirst, (f) =>
    [...(f.links || []).filter((l) => l.kind !== 'linkedin').map((l) => l.url), ...(f.portfolio_links || [])]);

  const references = mergeList(pool, fs, 'Manager/Supervisor References', P.cvFirst, (f) => f.references, (r) => norm(`${r.Name}|${r.Email}`));
  const emergency = mergeList(pool, fs, 'Emergency & Payroll-lite.Emergency contacts', ['cv'], (f) => f.emergency_contacts, (e) => norm(`${e.Name}|${e.Phone}`));

  const structuredData: Record<string, any> = {
    'Identity & Contact': identity,
    'Role & Employment': role,
    'Career History': careerAll,
    'Manager/Supervisor References': references,
    'Education & Credentials': {
      Degrees: degrees,
      Certifications: certs,
      'Licenses/Regulatory Registrations': licenses,
    },
    'Skills & Tools': {
      'Technical skills': techSkills,
      'Business/Soft skills': softSkills,
      'Tools used': tools,
    },
    'Compliance & Security': {
      'Background check status/date': NP,
      'Sanctions/PEP screening result': NP,
      'NDA signed date/version': NP,
      'Security training completion/certifications': [],
      'Equipment/assets assigned': [],
    },
    'Availability & Work Patterns': {
      'Preferred working hours/timezone': NP,
      'On-call eligibility': NP,
      'Travel readiness %': NP,
    },
    'Health & Safety': { 'Fitness-for-work attestation': NP, 'PPE sizing': NP },
    'Emergency & Payroll-lite': {
      'Emergency contacts': emergency,
      'Bank details': { IBAN: NP, SWIFT: NP },
      'Tax ID': NP,
    },
    'Public Social/Professional': {
      'LinkedIn profile': linkedinProfile !== NP ? linkedinProfile : (opts.linkedinUrl || NP),
      GitHub: github?.url || NP,
      'GitHub/Portfolio/Behance': portfolio.length ? portfolio.join(', ') : NP,
      // Full, retrievable list of every link the user provided across all sources
      'All links': allLinks.map(({ url, kind, label, source }) => ({ url, kind, label, source })),
    },
    Personal: {
      'Marital status': pick('Personal.Marital status', P.personal, (f) => f.marital_status),
      Religion: pick('Personal.Religion', P.personal, (f) => f.religion),
      'Dependents count': NP,
      'Accessibility accommodations needed': NP,
    },
  };
  if (linkedinProfile === NP && opts.linkedinUrl) fs['Public Social/Professional.LinkedIn profile'] = { source: 'system' };

  return { structuredData, fieldSources: fs };
}

// ---------- helpers ----------

function norm(s: unknown): string {
  return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function isWorkEmail(e: string): boolean {
  return !/@(gmail|yahoo|hotmail|outlook|icloud|live|proton|protonmail|aol|mail)\./i.test(e);
}

function isPlausiblePhone(p: string): boolean {
  return /^\+?\d{10,15}$/.test(String(p).replace(/[\s\-()]/g, ''));
}

function usernameFromUrl(url?: string): string | undefined {
  const m = url?.match(/linkedin\.com\/in\/([^/?#]+)/i);
  return m?.[1];
}

function titleFromHeadline(h?: string): string | undefined {
  if (!h) return undefined;
  // "AI Engineer at Raya | ML | NLP" -> "AI Engineer"
  return h.split(/\s+(?:at|@)\s+|[|•·]/i)[0]?.trim() || undefined;
}

function isCurrent(end?: string): boolean {
  return isEmpty(end) || /present|current|now|حتى الآن/i.test(String(end));
}

function ageFromDob(dob: string): number | null {
  const m = dob.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < mo || (now.getUTCMonth() + 1 === mo && now.getUTCDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** Merge career history from all sources, de-duplicating by company+title, richest entry wins. */
function mergeCareer(pool: DataPool, fs: FieldSources): CareerEntry[] {
  const order: SourceType[] = ['cv', 'linkedin', 'supporting'];
  const out: CareerEntry[] = [];
  const contributing = new Set<SourceType>();
  for (const s of order) {
    for (const raw of pool[s]?.career_history || []) {
      const entry: CareerEntry = {
        Company: raw.Company || NP,
        Title: raw.Title || NP,
        'Start date': raw['Start date'] || NP,
        'End date': raw['End date'] || NP,
        Responsibilities: Array.isArray(raw.Responsibilities) ? raw.Responsibilities : [],
        Achievements: Array.isArray(raw.Achievements) ? raw.Achievements : [],
      };
      const key = norm(`${entry.Company}|${entry.Title}`);
      const dup = out.find((e) => norm(`${e.Company}|${e.Title}`) === key || (norm(e.Company) === norm(entry.Company) && sameYear(e['Start date'], entry['Start date'])));
      if (dup) {
        // enrich with anything the existing entry lacks
        if (dup['Start date'] === NP && entry['Start date'] !== NP) dup['Start date'] = entry['Start date'];
        if (dup['End date'] === NP && entry['End date'] !== NP) dup['End date'] = entry['End date'];
        for (const r of entry.Responsibilities) if (!dup.Responsibilities.some((x) => norm(x) === norm(r))) dup.Responsibilities.push(r);
        for (const a of entry.Achievements) if (!dup.Achievements.some((x) => norm(x) === norm(a))) dup.Achievements.push(a);
      } else {
        out.push(entry);
      }
      contributing.add(s);
    }
  }
  if (contributing.size) fs['Career History'] = { source: [...contributing][0], alternatives: [...contributing].slice(1).map((s) => ({ source: s, value: 'merged' })) };
  // current roles first, then by start date desc
  out.sort((a, b) => Number(isCurrent(b['End date'])) - Number(isCurrent(a['End date'])) || String(b['Start date']).localeCompare(String(a['Start date'])));
  return out;
}

function sameYear(a?: string, b?: string): boolean {
  const ya = String(a || '').match(/\d{4}/)?.[0];
  const yb = String(b || '').match(/\d{4}/)?.[0];
  return !!ya && ya === yb;
}

function mergeList<T>(
  pool: DataPool,
  fs: FieldSources,
  path: string,
  order: SourceType[],
  reader: (f: SourceFacts) => T[] | undefined,
  keyOf: (item: T) => string,
): T[] {
  const out: T[] = [];
  const keys = new Set<string>();
  const contributing: SourceType[] = [];
  for (const s of order) {
    const items = reader(pool[s] || {}) || [];
    let used = false;
    for (const item of items) {
      const k = keyOf(item);
      if (!k || keys.has(k)) continue;
      keys.add(k);
      out.push(item);
      used = true;
    }
    if (used) contributing.push(s);
  }
  if (contributing.length) fs[path] = { source: contributing[0], alternatives: contributing.slice(1).map((s) => ({ source: s, value: 'merged' })) };
  return out;
}

function mergeStrings(
  pool: DataPool,
  fs: FieldSources,
  path: string,
  order: SourceType[],
  reader: (f: SourceFacts) => string[] | undefined,
): string[] {
  return mergeList(pool, fs, path, order, reader, (s) => norm(s));
}
