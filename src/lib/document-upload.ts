export const MAX_SUPPORTING_DOCUMENTS = 5;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export function validateDocument(file: { size: number; type: string }): string | null {
  if (!file.size) return 'Please select a non-empty document.';
  if (file.size > MAX_DOCUMENT_BYTES) return 'Please select a file no larger than 10MB.';
  if (!['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) return 'Please upload a PDF, JPG, or PNG file.';
  return null;
}
