import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAIChat } from '../../supabase/functions/_shared/openai';

describe('direct OpenAI app operations', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(['intent routing', 'SQL generation', 'employee answers', 'voice chat'])('sends %s directly to OpenAI and preserves JSON results', async (operation) => {
    const response = new Response(JSON.stringify({ choices: [{ message: { content: '{"answer":"Saved facts"}' } }] }));
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    const result = await openAIChat('test-only-key', [{ role: 'system', content: `JSON ${operation}` }, { role: 'user', content: 'My question' }], { temperature: 0.1 });
    expect(fetchMock).toHaveBeenCalledWith('https://api.openai.com/v1/chat/completions', expect.objectContaining({ headers: { Authorization: 'Bearer test-only-key', 'Content-Type': 'application/json' } }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ model: 'gpt-4.1-2025-04-14', messages: [{ role: 'system', content: `JSON ${operation}` }, { role: 'user', content: 'My question' }], temperature: 0.1, response_format: { type: 'json_object' } });
    expect(await result.json()).toEqual({ choices: [{ message: { content: '{"answer":"Saved facts"}' } }] });
  });

  it('rejects a missing key before sending any data', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(() => openAIChat('', [])).toThrow('OPENAI_API_KEY is not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns provider failures without Gateway fallback or automatic retries', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await openAIChat('test-only-key', [])).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});