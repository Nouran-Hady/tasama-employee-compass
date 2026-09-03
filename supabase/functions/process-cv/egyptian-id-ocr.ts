// Deterministic decoding of the Egyptian 14-digit National ID number.
// Format: C YY MM DD GG SSSS K
//   C  = century (2 → 1900s, 3 → 2000s)
//   YY MM DD = birth date
//   GG = governorate code
//   SSSS = serial; the last serial digit is odd for male, even for female
//   K  = check digit

const GOVERNORATES: Record<string, string> = {
  '01': 'Cairo', '02': 'Alexandria', '03': 'Port Said', '04': 'Suez',
  '11': 'Damietta', '12': 'Dakahlia', '13': 'Sharqia', '14': 'Qalyubia',
  '15': 'Kafr El Sheikh', '16': 'Gharbia', '17': 'Monufia', '18': 'Beheira',
  '19': 'Ismailia', '21': 'Giza', '22': 'Beni Suef', '23': 'Fayoum',
  '24': 'Minya', '25': 'Assiut', '26': 'Sohag', '27': 'Qena', '28': 'Aswan',
  '29': 'Luxor', '31': 'Red Sea', '32': 'New Valley', '33': 'Matrouh',
  '34': 'North Sinai', '35': 'South Sinai', '88': 'Foreign-born',
};

export interface DecodedEgyptianId {
  nationalId: string;
  dateOfBirth: string; // YYYY-MM-DD
  age: number;
  gender: 'Male' | 'Female';
  governorate: string;
}

/** Convert Arabic-Indic (٠-٩) and Persian (۰-۹) digits to ASCII. */
export function normalizeDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

/** Strip bidi / zero-width control characters that Arabic OCR frequently injects. */
export function stripInvisible(text: string): string {
  return text.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/g, '');
}

/** Normalize text and collapse whitespace between digits, returning ASCII-digit text. */
function prepare(text: string): string {
  return normalizeDigits(stripInvisible(text)).replace(/(\d)[\s\u00A0]+(?=\d)/g, '$1');
}

/** Return every run of >= 14 digits found in the text (diagnostic + candidate source). */
export function findDigitRuns(text: string): string[] {
  if (!text) return [];
  return prepare(text).match(/\d{14,}/g) || [];
}

/** Try to decode one exact 14-digit string. Returns null if it is not a valid ID. */
export function decodeExactId(id: string): DecodedEgyptianId | null {
  if (!/^[23]\d{13}$/.test(id)) return null;
  const century = id[0] === '2' ? 1900 : 2000;
  const year = century + parseInt(id.slice(1, 3), 10);
  const month = parseInt(id.slice(3, 5), 10);
  const day = parseInt(id.slice(5, 7), 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const birth = new Date(Date.UTC(year, month - 1, day));
  const now = new Date();
  if (birth.getUTCMonth() !== month - 1 || birth > now) return null;

  const gov = id.slice(7, 9);
  const genderDigit = parseInt(id[12], 10);

  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age--;

  return {
    nationalId: id,
    dateOfBirth: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    age,
    gender: genderDigit % 2 === 1 ? 'Male' : 'Female',
    governorate: GOVERNORATES[gov] || `Unknown (${gov})`,
  };
}

/**
 * Find and decode the 14-digit national ID in any OCR text.
 * Scans every 14-digit window of every long digit run (no word-boundary reliance),
 * preferring candidates with a known governorate code and a plausible age.
 */
export function decodeEgyptianNationalId(text: string): DecodedEgyptianId | null {
  if (!text) return null;
  const runs = findDigitRuns(text);
  const seen = new Set<string>();
  let best: DecodedEgyptianId | null = null;
  let bestScore = -1;

  for (const run of runs) {
    for (let i = 0; i + 14 <= run.length; i++) {
      const candidate = run.slice(i, i + 14);
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      const decoded = decodeExactId(candidate);
      if (!decoded) continue;
      let score = 0;
      if (!decoded.governorate.startsWith('Unknown')) score += 2;
      if (decoded.age >= 14 && decoded.age <= 90) score += 1;
      if (run.length === 14) score += 1; // clean standalone number
      if (score > bestScore) {
        best = decoded;
        bestScore = score;
      }
    }
  }
  return best;
}

/** Extract the card expiry date ("البطاقة سارية حتى YYYY/MM/DD") from back-side text. */
export function extractIdExpiry(text: string): string | null {
  if (!text) return null;
  const m = prepare(text).match(/(\d{4})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

/**
 * Parse the Arabic back side of an Egyptian National ID for marital status
 * (الحالة الاجتماعية) and religion. OCR text is noisy, so we match on
 * diacritic-stripped keywords rather than exact lines.
 */
export interface EgyptianIdBackInfo {
  maritalStatus: string | null; // English: Single | Married | Divorced | Widowed
  maritalStatusArabic: string | null;
  religion: string | null;
}

function normalizeArabic(text: string): string {
  return stripInvisible(text)
    .replace(/[\u064B-\u0652\u0640]/g, '') // tashkeel + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export function parseEgyptianIdBack(text: string): EgyptianIdBackInfo {
  const t = normalizeArabic(text || '');
  const patterns: Array<[RegExp, string, string]> = [
    [/(?:^|[^\u0600-\u06FF])(انسه|اعزب|عزباء)(?![\u0600-\u06FF])/, 'Single', 'أعزب'],
    [/متزوج(?:ه)?(?![\u0600-\u06FF])/, 'Married', 'متزوج'],
    [/مطلق(?:ه)?(?![\u0600-\u06FF])/, 'Divorced', 'مطلق'],
    [/ارمل(?:ه)?(?![\u0600-\u06FF])/, 'Widowed', 'أرمل'],
  ];
  let maritalStatus: string | null = null;
  let maritalStatusArabic: string | null = null;
  for (const [re, en, ar] of patterns) {
    if (re.test(t)) { maritalStatus = en; maritalStatusArabic = ar; break; }
  }

  let religion: string | null = null;
  if (/مسلم(?:ه)?(?![\u0600-\u06FF])/.test(t)) religion = 'Muslim';
  else if (/مسيحي(?:ه)?(?![\u0600-\u06FF])/.test(t)) religion = 'Christian';

  return { maritalStatus, maritalStatusArabic, religion };
}
