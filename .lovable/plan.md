# Per-user Data Pool + Field Resolver

Yes — this is a good idea, and it fixes real problems in the current pipeline. Today the intake sends CV text, National ID OCR and the LinkedIn profile into a single AI prompt, keeps only the AI's final answer, and throws the raw material away. That is why re-runs "remember" old values, why the National ID had to be patched with overrides, and why nobody can see *where* a value like "AI Engineer" came from.

The change: store every raw source per user in a **data pool**, then fill each profile field by **searching the pool with clear per-field rules**, keeping a record of which source won.

## How it will work

```text
 CV (Azure OCR)  ─┐
 ID front/back   ─┼─▶  DATA POOL (per user, per source, raw + parsed)
 LinkedIn (ScrapingDog) ┘            │
                                     ▼
                         FIELD RESOLVER (rules per field)
                         Name        : ID (legal) / LinkedIn (preferred) / CV
                         Job title   : LinkedIn current role → CV latest role
                         DOB, gender : decoded from 14-digit ID (never AI)
                         Skills      : union of CV + LinkedIn, de-duplicated
                         ...
                                     ▼
                         PROFILE FIELDS + "source" tag on each value
```

Example outcome for your case:
- Name → "Nouran Hady" (preferred, from LinkedIn/CV), legal name from the ID card
- Job title → "AI Engineer" (LinkedIn headline; CV as fallback)
- Each value shows a small source badge (ID / CV / LinkedIn) in the Review step and My Profile

## What changes for the user

1. **Intake works the same** (Upload → LinkedIn → Process → Review → Submit), but processing becomes two visible sub-steps: "Collecting sources" then "Filling profile".
2. **Review step** shows a source badge next to each field and, when sources disagree (e.g. two different job titles), a small dropdown to pick the alternative.
3. **Re-running intake** with a new CV replaces only the CV entry in the pool; the ID and LinkedIn entries stay. No more stale values from the first run.
4. **HR** can open an employee's profile and see the raw sources behind it (audit/evidence).

## Technical details

**Database**
- New table `employee_sources` (data pool): `user_id`, `source_type` (`cv` | `id_front` | `id_back` | `linkedin`), `raw_text`, `raw_json`, `parsed_json`, `file_name`, `captured_at`. Unique on `(user_id, source_type)` so re-uploads upsert. RLS: owner read/write, HR/admin read. GRANTs included.
- `employee_results.structured_data` keeps its current shape (nothing downstream breaks) plus a new sibling column `field_sources jsonb` mapping field path → source and alternatives.

**Edge function `process-cv`** split into two stages inside the same function:
1. *Collect*: run Azure (CV, ID), ScrapingDog (LinkedIn) as today; per source run a **small, focused AI extraction** (e.g. "from this CV extract name, titles, employers, skills, education") and write raw + parsed to `employee_sources`. Deterministic ID decoding (`egyptian-id-ocr.ts`) stays and feeds `parsed_json` for the ID entries.
2. *Resolve*: pure TypeScript `resolveProfile(pool)` with an explicit priority table per field (no AI in this step, so it is fast, cheap and testable). Produces `structured_data` + `field_sources`. Existing overrides (DOB, gender, phone-serial guard, marital status) become resolver rules instead of ad-hoc patches.
- A new `mode: "resolve_only"` lets the client re-fill fields from the existing pool without re-calling Azure/AI.

**Frontend**
- `EmployeeIntake.tsx`: progress UI for the two stages; Review step renders source badges and an "alternatives" picker per field using `field_sources`; the "Update my data" action re-collects only changed sources.
- `StructuredDataDisplay.tsx`: optional `fieldSources` prop to show badges.
- `MyProfile.tsx` / HR employee view: "Sources" tab listing pool entries (file name, captured date, expandable raw text).

**Not changing**: the JSONB paths used by analytics-chat, exports and My Profile; auth/roles; Azure/ScrapingDog credentials.

## Order of work
1. Migration for `employee_sources` + `field_sources` column.
2. Refactor `process-cv` into collect + resolve; unit-test the resolver with a fixture (your Nouran example).
3. Intake UI: two-stage progress, badges, alternatives picker.
4. Sources tab on profile pages.
