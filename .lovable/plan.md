# Fix stale intake data on re-run and National ID date-of-birth extraction

## What is happening

### 1. "It caches from the first time"
The intake page keeps the previous run's results in memory/session storage and never re-processes:

- On page load, the session-recovery step restores the old `structuredData` (as long as a record exists in the database) and jumps straight to Step 4 with a "Session Recovered" toast.
- Uploading new files in Step 1 does not clear the old `structuredData`.
- Step 3 only calls the backend when `structuredData` is empty (`if (currentStep === 3 && !isProcessing && !structuredData)`), so with old data present it skips processing entirely and auto-advances to Step 4 showing the first run's data.

### 2. Date of birth not extracted from the National ID
The latest processing log shows `Decoded National ID: null` even though the ID number `30212012102889` was clearly present in the OCR text (the AI later picked it up). The deterministic decoder's regex `\b[23]\d{13}\b` is too strict for real OCR output. Reproduced locally:

```text
"٣٠٢١٢٠١٢١٠٢٨٨٩"            -> decoded OK
"٣<RTL mark>٠٢١٢٠١٢١٠٢٨٨٩"  -> null  (hidden bidi/zero-width chars from Arabic OCR)
"30212012102889KL5282600"    -> null  (digits glued to the serial / other text)
"٣٠٢١٢٠١٢١٠٢٨٨٩ 1"          -> null  (adjacent digit makes a 15-digit run)
```

When the decoder returns null, the AI is left to guess, so DOB ends up "Not Provided" or wrong.

## Changes

### Intake page (`src/pages/EmployeeIntake.tsx`)
1. **Uploading or removing any file in Step 1 resets the previous run**: clear `structuredData`, `extractedData`, and `consentData`, and drop the saved session progress. This guarantees Step 3 re-runs the backend with the new documents.
2. **Step 3 re-processes whenever new files are present**: track a "documents changed since last processing" flag so processing is triggered even if old results exist; only skip when the same upload was already processed.
3. **Session recovery only restores data when there are no new uploads**, and the recovery toast is shown only when we actually jump to Step 4. Add an explicit "Start over / Update my data" action in the Review step that clears state and returns to Step 1.
4. Keep the auto-save/upsert to `employee_results` so the new run overwrites the old row (it already upserts on `user_id`).

### National ID decoder (`supabase/functions/process-cv/egyptian-id-ocr.ts`)
1. Strip bidi/zero-width characters (U+200B–U+200F, U+202A–U+202E, U+2066–U+2069, U+FEFF) and all whitespace between digits before matching.
2. Replace the `\b`-based regex with a sliding-window scan: collect every digit run of length >= 14 and test each 14-digit window that starts with 2 or 3 for a valid date; also test the number found in Azure's `DocumentNumber` field and any 14-digit number present in the text regardless of surrounding letters.
3. Prefer a candidate whose decoded governorate code is known and whose birth year is plausible (1900–today).

### Backend safety net (`supabase/functions/process-cv/index.ts`)
1. Log the digit runs the decoder considered so failures are diagnosable in the function logs.
2. After the AI step, if `decoded` is still null but the AI returned a 14-digit "National ID number", run the decoder on that value and overwrite Date of birth / Age / Gender / Governorate deterministically (never trust the AI for these fields when a valid ID number exists).
3. Redeploy `process-cv`.

## Verification
- Run the intake twice with different documents and confirm the second run calls the backend (new request ID in logs) and shows the new data.
- Confirm Date of birth `2002-12-01`, Age 23, Female, Giza for ID `30212012102889` in the Review step, and that the logs show a non-null decoded ID.
