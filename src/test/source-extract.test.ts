import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractSourceFacts } from '../../supabase/functions/process-cv/source-extract';

// The app's TypeScript checker also checks the Deno module imported by this test.
declare global {
  var Deno: { env: { get(name: string): string | undefined } };
}

describe('direct OpenAI source extraction', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('Deno', { env: { get: vi.fn(() => 'test-only-key') } });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it.each(['cv', 'linkedin', 'supporting'] as const)('sends %s to OpenAI and returns mapped facts', async (source) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: ['Amina Hassan'], current_title: 'Engineer', tools: [], emails: ['Not Provided'] }) } }] })));
    const result = await extractSourceFacts(source, 'Amina Hassan, Engineer', 'test-request');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(options.headers.Authorization).toBe('Bearer test-only-key');
    expect(JSON.parse(options.body)).toMatchObject({ model: 'gpt-4.1-2025-04-14', response_format: { type: 'json_object' }, messages: [{ role: 'system' }, { role: 'user', content: 'Amina Hassan, Engineer' }] });
    expect(result).toEqual({ names: ['Amina Hassan'], current_title: 'Engineer' });
  });

  it('does not call OpenAI for empty text', async () => {
    expect(await extractSourceFacts('cv', ' ', 'test')).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a missing key without sending data', async () => {
    vi.stubGlobal('Deno', { env: { get: () => undefined } });
    await expect(extractSourceFacts('cv', 'CV text', 'test')).rejects.toThrow('OPENAI_API_KEY not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([401, 403, 429, 500])('reports OpenAI %s without retrying or falling back to Gateway', async (status) => {
    fetchMock.mockResolvedValue(new Response('{}', { status }));
    await expect(extractSourceFacts('cv', 'CV text', 'test')).rejects.toThrow(`OpenAI extraction failed for cv: ${status}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid JSON', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: 'not json' } }] })));
    await expect(extractSourceFacts('cv', 'CV text', 'test')).rejects.toThrow('AI extraction returned invalid JSON for cv');
  });
});