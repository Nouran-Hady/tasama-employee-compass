import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Age in whole years derived from a YYYY-MM-DD date of birth. Returns "" when unavailable. */
export function calculateAge(dob?: string | null): string {
  if (!dob) return "";
  const m = String(dob).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const now = new Date();
  let age = now.getFullYear() - y;
  const cm = now.getMonth() + 1;
  if (cm < mo || (cm === mo && now.getDate() < d)) age--;
  if (age < 0 || age > 120) return "";
  return String(age);
}
