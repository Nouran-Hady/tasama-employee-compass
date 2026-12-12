import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  user: { id: 'employee-test' },
  persistence: { isSaving: false, saveToSession: vi.fn(), loadFromSession: vi.fn(), autoSaveProcessedData: vi.fn().mockResolvedValue({ success: true }), completeFinalSubmission: vi.fn(), clearSavedData: vi.fn() },
  invoke: vi.fn((_name: string, _options: { body: Record<string, unknown> }) => new Promise(() => {})),
  toast: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user, loading: false }) }));
vi.mock('@/hooks/useDataPersistence', () => ({ useDataPersistence: () => mocks.persistence }));
vi.mock('@/hooks/useRetry', () => ({ useRetry: () => ({ isRetrying: false, executeWithRetry: vi.fn() }) }));
vi.mock('@/hooks/useLinkedInAuth', () => ({ useLinkedInAuth: () => ({ isConnected: false }) }));
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('@/components/StructuredDataDisplay', () => ({ StructuredDataDisplay: () => null }));
import EmployeeIntake from '../pages/EmployeeIntake';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe('employee intake document rules', () => {
  it('removes ID-card uploads and accepts a CV without supporting documents', async () => {
    render(<MemoryRouter><EmployeeIntake /></MemoryRouter>);
    expect(screen.queryByText('National ID - Front Side')).not.toBeInTheDocument();
    expect(screen.queryByText('National ID - Back Side')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue to LinkedIn' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Curriculum Vitae (CV) *'), { target: { files: [new File(['cv'], 'cv.pdf', { type: 'application/pdf' })] } });
    expect(screen.getByRole('button', { name: 'Continue to LinkedIn' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to LinkedIn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Processing' }));
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
    const body = mocks.invoke.mock.calls[0][1].body;
    expect(body.supportingDocuments).toEqual([]);
    expect(body).not.toHaveProperty('nationalIdFront');
    expect(body).not.toHaveProperty('nationalIdBack');
  });
  it('sends optional documents alongside the CV for extraction', async () => {
    render(<MemoryRouter><EmployeeIntake /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Curriculum Vitae (CV) *'), { target: { files: [new File(['cv'], 'cv.pdf', { type: 'application/pdf' })] } });
    fireEvent.change(screen.getByLabelText('Supporting documents (optional)'), { target: { files: [new File(['certificate'], 'certificate.pdf', { type: 'application/pdf' })] } });
    expect(screen.getByText('certificate.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to LinkedIn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Processing' }));
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
    expect(mocks.invoke.mock.calls[0][1].body.supportingDocuments).toEqual([expect.objectContaining({ name: 'certificate.pdf', data: expect.any(String) })]);
  });
});
