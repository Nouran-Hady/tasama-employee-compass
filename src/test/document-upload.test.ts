import { describe, expect, it } from 'vitest';
import { validateDocument, MAX_SUPPORTING_DOCUMENTS, MAX_DOCUMENT_BYTES } from '../lib/document-upload';
import { mergeSupportingFacts } from '../../supabase/functions/process-cv/supporting';
import { resolveProfile } from '../../supabase/functions/process-cv/resolver';
describe('supporting documents', () => {
  it('accepts PDFs and images up to 10MB', () => {
    for (const type of ['application/pdf', 'image/jpeg', 'image/png']) expect(validateDocument({ type, size: MAX_DOCUMENT_BYTES })).toBeNull();
  });
  it('rejects oversized, empty, and unsupported files', () => {
    expect(validateDocument({ type: 'application/pdf', size: MAX_DOCUMENT_BYTES + 1 })).toContain('10MB');
    expect(validateDocument({ type: 'application/pdf', size: 0 })).not.toBeNull();
    expect(validateDocument({ type: 'application/x-executable', size: 100 })).not.toBeNull();
    expect(MAX_SUPPORTING_DOCUMENTS).toBe(5);
  });
  it('preserves facts across multiple documents and fills profile fields', () => {
    const facts = mergeSupportingFacts([
      { name: 'a.pdf', storage_path: 'a', raw_text: '', facts: { certifications: [{ Name: 'Azure', Issuer: 'Microsoft', ID: '', Validity: '', Expiry: '', Evidence: '' }] } },
      { name: 'b.pdf', storage_path: 'b', raw_text: '', facts: { certifications: [{ Name: 'AWS', Issuer: 'Amazon', ID: '', Validity: '', Expiry: '', Evidence: '' }], date_of_birth: '1998-01-01' } },
    ]);
    const result = resolveProfile({ cv: { names: ['Employee'] }, supporting: facts });
    expect(result.structuredData['Education & Credentials'].Certifications.map(c => c.Name)).toEqual(['Azure', 'AWS']);
    expect(result.structuredData['Identity & Contact']['Date of birth']).toBe('1998-01-01');
    expect(result.fieldSources['Identity & Contact.Date of birth'].source).toBe('supporting');
  });
  it('merges supporting employment history without replacing CV facts', () => {
    const career = { Company: 'Example', Title: 'Engineer', 'Start date': '2024-01-01', 'End date': '', Responsibilities: ['Delivery'], Achievements: [] };
    const result = resolveProfile({ cv: { current_title: 'Lead' }, supporting: { current_title: 'Engineer', career_history: [career] } });
    expect(result.structuredData['Career History'][0].Company).toBe('Example');
    expect(result.structuredData['Role & Employment']['Current job title']).toBe('Lead');
  });
});
