# Make Azure calls visible and confirm the right resource is used

## What the logs actually show

The most recent `process-cv` run (`req_1788441775127_oq09k2yea`) did call Azure Document Intelligence three times and each call succeeded:

- CV PDF: "Starting Azure Document Intelligence processing" -> "Document analysis completed successfully"
- ID front: "Azure ID front OCR succeeded" (`prebuilt-idDocument`)
- ID back: "Azure ID back OCR succeeded" (`prebuilt-read`)

So Azure is being called. The log lines just do not say "Azure" prominently for the CV step, and none of them show which Azure resource (host) was used. The code also has a hard-coded fallback host (`arabicenglishhandwritten.cognitiveservices.azure.com`) that is used silently if the endpoint secret is missing, so it is possible the calls are landing on the old resource instead of `documentintelligenceraya`.

## Plan

1. Re-set the Azure secrets
   - Open the secure form for `AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT` and `AZURE_DOCUMENT_INTELLIGENCE_KEY` so you can paste the Raya resource endpoint (`https://documentintelligenceraya.cognitiveservices.azure.com`) and its key.

2. Make Azure usage unmistakable in the logs (`supabase/functions/process-cv/index.ts`)
   - Remove the silent fallback endpoint; if the secret is missing, log a clear error and fail the OCR step instead of quietly using the old resource.
   - At function start, log one line: `Azure DI endpoint host: <hostname>` (host only, never the key).
   - Prefix every Azure log line consistently (`[Azure DI] CV analyze started/completed`, `[Azure DI] ID front ...`, `[Azure DI] ID back ...`) and include the HTTP status and model name on each call.
   - Log the `apim-request-id` header Azure returns so a call can be matched against the Azure portal.

3. Redeploy `process-cv` and run one intake to confirm the new log lines appear and show the `documentintelligenceraya` host.

## Technical notes

- Files touched: `supabase/functions/process-cv/index.ts` only (plus the two secrets).
- No change to the extraction logic, models, or API version (`2023-07-31`); this is logging and configuration hardening.
- The back-of-ID call still uses `prebuilt-read`; switching it to `prebuilt-idDocument` (agreed earlier) can be folded in if desired, but is out of scope for this fix.
