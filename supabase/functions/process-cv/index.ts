import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { decodeEgyptianNationalId, extractIdExpiry, findDigitRuns, parseEgyptianIdBack } from './egyptian-id-ocr.ts';
import { extractSourceFacts, compact, type SourceFacts, type SourceType } from './source-extract.ts';
import { resolveProfile, type DataPool } from './resolver.ts';
import { harvestLinks } from './links.ts';
import { mergeSupportingFacts, type SupportingDocument } from './supporting.ts';
import { z } from 'npm:zod@3.25.76';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface FileData {
  data: string; // base64 encoded
  name: string;
  type: string;
  size: number;
}

interface RequestBody {
  mode?: 'collect' | 'resolve_only';
  cvFile?: FileData;
  supportingDocuments?: FileData[];
  nationalIdFront?: FileData;
  nationalIdBack?: FileData;
  linkedinUrl?: string;
  linkedinData?: any;
}

interface PoolRow {
  source_type: SourceType;
  file_name: string | null;
  raw_text: string | null;
  raw_json: any;
  parsed_json: SourceFacts | null;
  captured_at: string;
}

// Configuration
const azureDocumentIntelligenceKey = Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_KEY');
// No silent fallback: the endpoint must be configured explicitly so we never hit the wrong resource.
const azureDocumentIntelligenceEndpoint = (Deno.env.get('AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT') || '').replace(/\/+$/, '');
const azureHost = (() => { try { return new URL(azureDocumentIntelligenceEndpoint).host; } catch { return '(invalid or missing endpoint)'; } })();
const scrapingDogApiKey = Deno.env.get('SCRAPINGDOG_API_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Validation
const allowedContentTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
const maxFileSize = 10 * 1024 * 1024; // 10MB

function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function validateFile(file: FileData): string | null {
  if (!file || !file.data) return 'File data is missing';
  if (!allowedContentTypes.includes(file.type)) return `Unsupported file type: ${file.type}`;
  if (file.size > maxFileSize) return `File too large: ${Math.round(file.size / 1024 / 1024)}MB`;
  return null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function toBytes(file: FileData): Uint8Array {
  return Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = generateRequestId();
  console.log(`Process-CV function invoked - Request ID: ${requestId}`);

  try {
    console.log(`${requestId} - [Azure DI] endpoint host: ${azureHost}`);
    if (!azureDocumentIntelligenceKey || !azureDocumentIntelligenceEndpoint) {
      console.error(`${requestId} - [Azure DI] Missing AZURE_DOCUMENT_INTELLIGENCE_KEY or AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT`);
      return json({ success: false, error: 'Service configuration error', requestId }, 500);
    }

    // Authentication is mandatory
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return json({ success: false, error: 'Authentication required', requestId }, 401);
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      console.error(`${requestId} - Authentication failed:`, authError?.message);
      return json({ success: false, error: 'Invalid or expired token', requestId }, 401);
    }

    const userId = user.id;

    // Fetch username from profiles table, falling back to the sign-up metadata
    const { data: profile } = await supabase
      .from('profiles')
      .select('username')
      .eq('user_id', user.id)
      .maybeSingle();

    const username: string | null = profile?.username
      || user.user_metadata?.username
      || user.user_metadata?.full_name
      || (user.email ? user.email.split('@')[0] : null);

    if (!profile && username) {
      await supabase
        .from('profiles')
        .upsert({ user_id: user.id, username, full_name: username }, { onConflict: 'user_id' });
    }
    console.log(`${requestId} - User authenticated: ${userId}, username: ${username}`);

    // Parse body safely
    let body: RequestBody;
    try {
      body = await req.json();
    } catch {
      return json({ success: false, error: 'Invalid JSON payload', requestId }, 400);
    }

    const fileSchema = z.object({ data: z.string().min(1).max(14 * 1024 * 1024), name: z.string().min(1).max(255), type: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/jpg']), size: z.number().int().positive().max(maxFileSize) });
    const parsed = z.object({ mode: z.enum(['collect', 'resolve_only']).optional(), cvFile: fileSchema.nullish(), nationalIdFront: fileSchema.nullish(), nationalIdBack: fileSchema.nullish(), supportingDocuments: z.array(fileSchema).max(5).optional(), linkedinUrl: z.string().max(2048).nullish(), linkedinData: z.unknown().optional() }).safeParse(body);
    if (!parsed.success) return json({ success: false, error: 'Invalid document request. Use up to 5 supporting PDFs or images, 10MB each.', requestId }, 400);
    body = parsed.data;
    const mode = body.mode === 'resolve_only' ? 'resolve_only' : 'collect';
    console.log(`Request ${requestId} - Mode: ${mode}`, {
      hasCv: !!body.cvFile,
      hasNationalIdFront: !!body.nationalIdFront,
      hasNationalIdBack: !!body.nationalIdBack,
      hasLinkedinUrl: !!body.linkedinUrl,
      hasLinkedinData: !!body.linkedinData
    });

    // Helper: store the original uploaded file in the employee's documents folder
    // Layout: employee-documents/<auth user id>/<source_type>/<timestamp>-<safe file name>
    const storeDocument = async (source: SourceType, file: FileData): Promise<string | null> => {
      try {
        const safeName = (file.name || `${source}.bin`).replace(/[^\w.\-]+/g, '_').slice(-120);
        const path = `${userId}/${source}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
        const { error } = await supabase.storage
          .from('employee-documents')
          .upload(path, toBytes(file), { contentType: file.type, upsert: false });
        if (error) { console.error(`${requestId} - [Docs] upload failed for ${source}:`, error.message); return null; }
        console.log(`${requestId} - [Docs] stored ${source} at ${path}`);
        return path;
      } catch (e) {
        console.error(`${requestId} - [Docs] upload error for ${source}:`, e.message);
        return null;
      }
    };

    // Helper: upsert one source into the per-user data pool
    const savePoolRow = async (row: Omit<PoolRow, 'captured_at'> & { storage_path?: string | null }) => {
      const { error } = await supabase
        .from('employee_sources')
        .upsert({
          user_id: userId,
          source_type: row.source_type,
          file_name: row.file_name,
          raw_text: row.raw_text,
          raw_json: row.raw_json ?? null,
          parsed_json: row.parsed_json ?? null,
          storage_path: row.storage_path ?? null,
          captured_at: new Date().toISOString(),
        }, { onConflict: 'user_id,source_type' });
      if (error) throw new Error(`Could not save ${row.source_type} data pool: ${error.message}`);
      else console.log(`${requestId} - [Pool] saved ${row.source_type}`);
    };

    const collectErrors: Record<string, string> = {};

    // ================= STAGE 1: COLLECT =================
    if (mode === 'collect') {
      if (!body.cvFile && !body.nationalIdFront && !body.nationalIdBack && !body.linkedinUrl && !body.supportingDocuments?.length) {
        return json({ success: false, error: 'Provide a CV, supporting document or LinkedIn URL', requestId }, 400);
      }
      for (const [label, f] of [['CV', body.cvFile], ['National ID Front', body.nationalIdFront], ['National ID Back', body.nationalIdBack]] as const) {
        if (f) {
          const err = validateFile(f);
          if (err) return json({ success: false, error: `${label} validation failed: ${err}`, requestId }, 400);
        }
      }

      // --- CV: Azure OCR -> focused facts
      const cvTask = (async () => {
        if (!body.cvFile) return;
        const cvPathPromise = storeDocument('cv', body.cvFile);
        try {
          const text = await extractTextFromDocument(toBytes(body.cvFile), body.cvFile.type, body.cvFile.name, requestId);
          let facts: SourceFacts = {};
          if (text.trim()) {
            try { facts = await extractSourceFacts('cv', text, requestId); }
            catch (e) { collectErrors.cv_extract = e.message; console.error(`${requestId} - CV facts extraction failed:`, e.message); }
          }
          // Deterministic link harvest: keep every URL the CV contains (LinkedIn, GitHub, portfolio...)
          facts.links = harvestLinks(text, [facts.linkedin_url, ...(facts.portfolio_links || [])]);
          const cvLinkedIn = facts.links.find((l) => l.kind === 'linkedin');
          if (!facts.linkedin_url && cvLinkedIn) facts.linkedin_url = cvLinkedIn.url;
          console.log(`${requestId} - CV links harvested:`, facts.links.map((l) => `${l.kind}:${l.url}`));
          await savePoolRow({ source_type: 'cv', file_name: body.cvFile.name, raw_text: text, raw_json: null, parsed_json: facts, storage_path: await cvPathPromise });
        } catch (e) {
          collectErrors.cv = e.message;
          console.error(`${requestId} - CV processing error:`, e.message);
        }
      })();

      // --- LinkedIn: ScrapingDog -> focused facts
      const linkedinTask = (async () => {
        const url = typeof body.linkedinUrl === 'string' ? body.linkedinUrl.trim() : '';
        const linkedinUrlRegex = /^https?:\/\/(www\.)?linkedin\.com\/in\/[\w\-%]{3,100}\/?$/i;
        let scraped: any = body.linkedinData || null;
        if (url && url.length <= 200 && linkedinUrlRegex.test(url) && scrapingDogApiKey) {
          try {
            scraped = await scrapeLinkedInProfile(url, scrapingDogApiKey, requestId);
          } catch (e) {
            collectErrors.linkedin = e.message;
            console.error(`${requestId} - LinkedIn scraping error:`, e.message);
          }
        } else if (url) {
          console.log(`${requestId} - LinkedIn URL skipped (invalid format or no API key)`);
        }
        if (!scraped && !url) return;
        let facts: SourceFacts = {};
        if (scraped) {
          try { facts = await extractSourceFacts('linkedin', JSON.stringify(scraped), requestId); }
          catch (e) { collectErrors.linkedin_extract = e.message; }
        }
        if (!facts.linkedin_url && url) facts.linkedin_url = url;
        // Always keep the URL the user typed (even if scraping failed) plus any links found in the profile
        facts.links = harvestLinks(scraped ? JSON.stringify(scraped) : '', [url, facts.linkedin_url, ...(facts.portfolio_links || [])]);
        await savePoolRow({ source_type: 'linkedin', file_name: url || null, raw_text: null, raw_json: scraped, parsed_json: facts });
      })();

      // --- National ID front/back: Azure OCR -> deterministic decode (+ small AI pass for name/address)
      const idTask = (async () => {
        if (!body.nationalIdFront && !body.nationalIdBack) return;
        const frontPathPromise = body.nationalIdFront ? storeDocument('id_front', body.nationalIdFront) : Promise.resolve(null);
        const backPathPromise = body.nationalIdBack ? storeDocument('id_back', body.nationalIdBack) : Promise.resolve(null);
        const [front, back] = await Promise.all([
          body.nationalIdFront
            ? extractEgyptianIdData(toBytes(body.nationalIdFront), body.nationalIdFront.type, 'front', requestId).catch((e) => { collectErrors.id_front = e.message; return null; })
            : Promise.resolve(null),
          body.nationalIdBack
            ? extractEgyptianIdData(toBytes(body.nationalIdBack), body.nationalIdBack.type, 'back', requestId).catch((e) => { collectErrors.id_back = e.message; return null; })
            : Promise.resolve(null),
        ]);

        const idText = [front?.content, front?.fields?.DocumentNumber, back?.content].filter(Boolean).join('\n');
        const decoded = decodeEgyptianNationalId(idText);
        const expiry = extractIdExpiry(back?.content || '');
        console.log(`${requestId} - ID digit runs considered:`, findDigitRuns(idText));
        console.log(`${requestId} - Decoded National ID:`, decoded, 'expiry:', expiry);

        const deterministic: SourceFacts = decoded ? {
          national_id: `${decoded.nationalId} (Egyptian National ID)`,
          date_of_birth: decoded.dateOfBirth,
          age: String(decoded.age),
          gender: decoded.gender,
          nationality: 'Egyptian',
          address: { governorate: decoded.governorate, country: 'Egypt' },
        } : {};

        if (front) {
          let ai: SourceFacts = {};
          const frontInput = [
            front.fields && Object.keys(front.fields).length ? `FIELDS:\n${JSON.stringify(front.fields)}` : '',
            `OCR TEXT:\n${front.content || ''}`,
          ].filter(Boolean).join('\n\n');
          try { ai = await extractSourceFacts('id_front', frontInput, requestId); }
          catch (e) { collectErrors.id_front_extract = e.message; }
          // Deterministic facts always win; AI only contributes the printed name + street/city.
          const facts: SourceFacts = compact({
            names: ai.names,
            ...deterministic,
            address: {
              city: ai.address?.city,
              governorate: deterministic.address?.governorate || ai.address?.governorate,
              country: 'Egypt',
            },
            national_id_expiry: expiry || undefined,
          });
          await savePoolRow({ source_type: 'id_front', file_name: body.nationalIdFront?.name || null, raw_text: front.content || '', raw_json: front.fields || null, parsed_json: facts, storage_path: await frontPathPromise });
        }

        if (back) {
          const info = parseEgyptianIdBack(back.content || '');
          console.log(`${requestId} - Parsed ID back info:`, info);
          let ai: SourceFacts = {};
          try { ai = await extractSourceFacts('id_back', back.content || '', requestId); }
          catch (e) { collectErrors.id_back_extract = e.message; }
          const facts: SourceFacts = compact({
            marital_status: info.maritalStatus,
            religion: info.religion,
            national_id_expiry: expiry,
            current_title: ai.current_title,
            // If the front failed but the back carried the number, keep identity facts here as fallback
            ...(front ? {} : deterministic),
          });
          await savePoolRow({ source_type: 'id_back', file_name: body.nationalIdBack?.name || null, raw_text: back.content || '', raw_json: back.fields || null, parsed_json: facts, storage_path: await backPathPromise });
        }
      })();

      const supportingTask = (async () => {
        if (!body.supportingDocuments?.length) return;
        const { data: previous, error: previousError } = await supabase.from('employee_sources').select('raw_json').eq('user_id', userId).eq('source_type', 'supporting').maybeSingle();
        if (previousError) { collectErrors.supporting = 'Could not load saved supporting documents'; return; }
        const documents: SupportingDocument[] = Array.isArray(previous?.raw_json?.documents) ? previous.raw_json.documents : [];
        let saved = 0;
        for (const [index, file] of body.supportingDocuments.entries()) {
          const key = `supporting_${index + 1}`;
          try {
            const path = await storeDocument('supporting', file);
            if (!path) throw new Error('Could not save the original document');
            // Keep the original even when OCR/extraction fails, so employees and HR can still view it.
            const document: SupportingDocument = { name: file.name, storage_path: path, raw_text: '', facts: {} };
            documents.push(document);
            saved++;
            document.raw_text = await extractTextFromDocument(toBytes(file), file.type, file.name, requestId);
            if (!document.raw_text.trim()) throw new Error('No readable text found; original document was saved');
            document.facts = await extractSourceFacts('supporting', document.raw_text, requestId);
            document.facts.links = harvestLinks(document.raw_text, [document.facts.linkedin_url, ...(document.facts.portfolio_links || [])]);
          } catch (e) { collectErrors[key] = e.message; }
        }
        if (saved) await savePoolRow({ source_type: 'supporting', file_name: `${documents.length} supporting document(s)`, raw_text: documents.map(d => `${d.name}\n${d.raw_text}`).join('\n\n'), raw_json: { documents }, parsed_json: mergeSupportingFacts(documents), storage_path: documents[documents.length - 1].storage_path });
        if (!saved) collectErrors.supporting = 'Supporting documents could not be saved';
      })();

      await Promise.all([cvTask, linkedinTask, idTask, supportingTask.catch((error) => {
        collectErrors.supporting = 'Could not save supporting-document facts. Your other sources can still be processed.';
        console.error(`${requestId} - Supporting document collection failed:`, error.message);
      })]);

      // A hard failure of every requested source is an error; partial failures are reported but not fatal.
      const requested = [body.cvFile && 'cv', body.nationalIdFront && 'id_front', body.nationalIdBack && 'id_back', body.linkedinUrl && 'linkedin', body.supportingDocuments?.length && 'supporting'].filter(Boolean) as string[];
      const hardFailed = requested.filter((s) => collectErrors[s]);
      if (requested.length && hardFailed.length === requested.length) {
        console.error(`${requestId} - All sources failed:`, collectErrors);
        return json({ success: false, error: 'No data could be extracted from the provided documents', details: collectErrors, requestId }, 400);
      }
    }

    // ================= STAGE 2: RESOLVE =================
    const { data: rows, error: poolError } = await supabase
      .from('employee_sources')
      .select('source_type, file_name, raw_text, raw_json, parsed_json, captured_at')
      .eq('user_id', userId);

    if (poolError) throw new Error(`Failed to load data pool: ${poolError.message}`);
    if (!rows || rows.length === 0) {
      return json({ success: false, error: 'No sources found for this user. Upload a CV, supporting document or LinkedIn URL first.', requestId }, 400);
    }

    const pool: DataPool = {};
    for (const r of rows as PoolRow[]) pool[r.source_type] = r.parsed_json || {};

    const { structuredData, fieldSources } = resolveProfile(pool, { username, linkedinUrl: body.linkedinUrl || null });
    console.log(`${requestId} - Resolved profile from sources:`, Object.keys(pool), 'fields with provenance:', Object.keys(fieldSources).length);

    const cvRow = (rows as PoolRow[]).find((r) => r.source_type === 'cv');

    return json({
      success: true,
      requestId,
      mode,
      structuredData,
      fieldSources,
      extractedText: cvRow?.raw_text || '',
      sources: (rows as PoolRow[]).map((r) => ({ source_type: r.source_type, file_name: r.file_name, captured_at: r.captured_at })),
      warnings: Object.keys(collectErrors).length ? collectErrors : undefined,
    });

  } catch (error) {
    console.error(`Request ${requestId} - Function error:`, error.message, error.stack);
    return json({ success: false, error: 'Document processing failed. Please try again or contact support.', requestId }, 500);
  }
});

// Azure Document Intelligence text extraction
async function extractTextFromDocument(
  fileBytes: Uint8Array,
  contentType: string,
  filename: string,
  requestId: string
): Promise<string> {
  console.log(`${requestId} - [Azure DI] CV analyze started (model=prebuilt-read, host=${azureHost}, file=${filename})`);

  const analyzeUrl = `${azureDocumentIntelligenceEndpoint}/formrecognizer/documentModels/prebuilt-read:analyze?api-version=2023-07-31`;

  const analyzeResponse = await fetch(analyzeUrl, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey!,
      'Content-Type': contentType,
    },
    body: fileBytes,
  });

  console.log(`${requestId} - [Azure DI] CV analyze HTTP ${analyzeResponse.status} apim-request-id=${analyzeResponse.headers.get('apim-request-id') || 'n/a'}`);
  if (!analyzeResponse.ok) {
    const errorText = await analyzeResponse.text();
    throw new Error(`Azure API analysis request failed: ${analyzeResponse.status} - ${errorText}`);
  }

  const operationLocation = analyzeResponse.headers.get('Operation-Location');
  if (!operationLocation) throw new Error('No operation location returned from Azure API');

  const maxAttempts = 30;
  const pollInterval = 2000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise(resolve => setTimeout(resolve, pollInterval));
    const resultResponse = await fetch(operationLocation, {
      headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey! },
    });
    if (!resultResponse.ok) throw new Error(`Azure API result request failed: ${resultResponse.status}`);
    const result = await resultResponse.json();
    if (result.status === 'succeeded') {
      console.log(`${requestId} - [Azure DI] CV analyze completed (chars=${result.analyzeResult?.content?.length || 0})`);
      return result.analyzeResult?.content || '';
    }
    if (result.status === 'failed') throw new Error(`Document analysis failed: ${JSON.stringify(result.error)}`);
    console.log(`${requestId} - [Azure DI] CV analysis in progress, attempt ${attempt + 1}/${maxAttempts}`);
  }
  throw new Error('Document analysis timed out');
}

// National ID OCR processing using Azure Document Intelligence
async function extractEgyptianIdData(
  imageBytes: Uint8Array,
  contentType: string,
  side: 'front' | 'back',
  requestId: string
): Promise<{ fields: Record<string, any>; content: string }> {
  console.log(`${requestId} - [Azure DI] ID ${side} analyze started (${imageBytes?.length || 0} bytes, ${contentType}, host=${azureHost})`);
  if (!imageBytes || imageBytes.length === 0) throw new Error('No image data provided.');

  // Front uses the prebuilt-idDocument model for structured fields; back uses prebuilt-read for raw Arabic text.
  const model = side === 'front' ? 'prebuilt-idDocument' : 'prebuilt-read';
  const analyzeUrl = `${azureDocumentIntelligenceEndpoint}/formrecognizer/documentModels/${model}:analyze?api-version=2023-07-31`;

  const analyzeResponse = await fetch(analyzeUrl, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey!, 'Content-Type': contentType },
    body: imageBytes,
  });

  console.log(`${requestId} - [Azure DI] ID ${side} analyze HTTP ${analyzeResponse.status} model=${model} apim-request-id=${analyzeResponse.headers.get('apim-request-id') || 'n/a'}`);
  if (!analyzeResponse.ok) {
    const errorText = await analyzeResponse.text();
    throw new Error(`Azure ID OCR request failed: ${analyzeResponse.status} - ${errorText}`);
  }
  const operationLocation = analyzeResponse.headers.get('Operation-Location');
  if (!operationLocation) throw new Error('No operation location returned from Azure ID OCR');

  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((r) => setTimeout(r, 2000));
    const resultResponse = await fetch(operationLocation, { headers: { 'Ocp-Apim-Subscription-Key': azureDocumentIntelligenceKey! } });
    if (!resultResponse.ok) throw new Error(`Azure ID OCR poll failed: ${resultResponse.status}`);
    const result = await resultResponse.json();
    if (result.status === 'succeeded') {
      console.log(`${requestId} - [Azure DI] ID ${side} analyze completed (model=${model})`);
      const doc = result.analyzeResult?.documents?.[0];
      const fields: Record<string, any> = {};
      if (doc?.fields) {
        for (const [k, v] of Object.entries<any>(doc.fields)) {
          fields[k] = v?.valueString ?? v?.content ?? v?.valueDate ?? v?.valueCountryRegion ?? null;
        }
      }
      return { fields, content: result.analyzeResult?.content || '' };
    }
    if (result.status === 'failed') throw new Error(`Azure ID OCR failed: ${JSON.stringify(result.error)}`);
  }
  throw new Error('Azure ID OCR timed out');
}

// LinkedIn profile scraping using ScrapingDog API
async function scrapeLinkedInProfile(linkedinUrl: string, apiKey: string, requestId: string): Promise<any> {
  const profileMatch = linkedinUrl.match(/\/in\/([^\/\?]+)/);
  if (!profileMatch) throw new Error('Invalid LinkedIn URL format');
  const profileId = profileMatch[1];
  console.log(`${requestId} - [ScrapingDog] fetching LinkedIn profile: ${profileId}`);

  const response = await fetch(
    `https://api.scrapingdog.com/linkedin?api_key=${apiKey}&type=profile&linkId=${encodeURIComponent(profileId)}&premium=true`,
    { headers: { Accept: 'application/json' } },
  );
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`ScrapingDog API error: ${response.status} - ${errorText}`);
  }
  const profileData = await response.json();
  console.log(`${requestId} - [ScrapingDog] profile scraped, keys:`, Array.isArray(profileData) ? `array(${profileData.length})` : Object.keys(profileData));
  return Array.isArray(profileData) ? profileData[0] : profileData;
}
