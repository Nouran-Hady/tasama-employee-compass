# Employee-aware Ask AI: fuzzy lookup + AI answer (vector DB later, if needed)

## Which is better?

**Start with fuzzy database search + AI regeneration. Do not add a vector DB yet.**

- Your questions are about a *named* employee ("summary of Nouran Hady", "LinkedIn of Nouran Hady"). That is a lookup, not a similarity search. Fuzzy name matching (`ILIKE` / trigram similarity) finds the right person reliably, and the full structured profile already exists in the database — it just needs to be handed to the AI to write the answer.
- A vector DB adds embeddings, a sync job on every intake, and an extra index to keep consistent, and it is *worse* at exact things (names, URLs, dates) — it would still return "-" for a LinkedIn URL if the chunk was not embedded.
- A vector index becomes worth it for *semantic* questions across many employees ("who has worked on fraud detection?", "find people similar to Nouran"). That is a clean phase 2 on top of this plan (pgvector inside the same database, one row per employee with metadata), and nothing here needs to be redone.

## What is wrong today (confirmed)

1. The assistant only generates SQL and renders the rows. There is no step that reads the retrieved data and writes a summary, so "write a summary" gives a table, and nested fields (education, skills) show as `[object Object]`.
2. The SQL prompt does not know where links are stored. Links are saved under `Public Social/Professional` (`LinkedIn`, `GitHub`, `All links`), so the generated query looked in the wrong place and returned "-". Nouran's row does contain `https://linkedin.com/in/nouran-hady-b44032201`.

## How it will work

```text
Question ──▶ Router (AI): is this about a specific person, or an aggregate?
                │
   person ──────┤                                  aggregate ───────┐
                ▼                                                   ▼
   Fuzzy match name across:                          Existing text-to-SQL path
   preferred / legal / cv_name /                     (unchanged, plus link paths
   linkedin_username / profiles                      added to the prompt)
                │
                ▼
   Load full profile + data-pool facts for the match
                │
                ▼
   AI writes the answer in prose from that data
   (summary, LinkedIn URL, skills list, etc.)
                │
                ▼
   Chat shows: text answer + "Matched: Nouran Hady (Software Developer)"
   + optional compact facts card; ambiguous names -> "Did you mean ...?"
```

Examples after the change:
- "write a summary about nouran hady" -> a paragraph: role at Raya IT, age 23, B.Sc. AI from Nile University, top skills, LinkedIn/GitHub links.
- "get the linkedin profile of nouran hady" -> the actual URL as a clickable link.
- "nouran hadi" (typo) -> still matches; two similar names -> asks which one.
- "how many employees have Python" -> still a chart, as today.

## Technical details

**Backend (`analytics-chat` edge function)**
- Add an intent step (same Lovable AI model): returns `{ mode: "person" | "aggregate", person_name?, ask? }`.
- Person mode:
  - New SQL function `search_employees(term text)` (security definer, HR/admin only) using `pg_trgm` `similarity()` + `ILIKE` over `Identity & Contact -> Preferred name / Full legal name / cv_name / linkedin_username` and `profiles.full_name / username`; returns top 5 with a score. Enable `pg_trgm` extension in the migration.
  - If best score is clearly ahead, load that employee's `structured_data`, `field_sources`, and `employee_sources.parsed_json` (CV, ID, LinkedIn facts); strip the raw National ID number and raw OCR text before sending to the AI.
  - Second AI call: system prompt "answer only from this JSON; if a value is missing say so; return links verbatim", producing `answer` (markdown) plus a small `facts` object (name, title, employer, links).
  - Response shape gains `mode`, `answer`, `matchedEmployee`, `candidates` (for disambiguation) alongside the existing `data / sql / chartType`.
- Aggregate mode: unchanged, but the schema prompt gets the `Public Social/Professional` paths (`LinkedIn`, `GitHub`, `All links[].url`) and a rule to use them for any link question.

**Frontend**
- `useAnalyticsChat.ts`: store `answer`, `matchedEmployee`, `candidates`.
- `AnalyticsChat.tsx`: render markdown answers; render candidate chips ("Did you mean…") that re-send the question with the chosen name; keep Save / Show SQL for aggregate results.
- `QueryResultDisplay.tsx`: render arrays/objects in table cells as readable text (e.g. "B.Sc. Information Technology — Nile University (2024)") and URLs as links, so no more `[object Object]`.

**Security**
- Same HR/admin gate as today; `search_employees` checks the role inside the function. No PII beyond what HR already sees; National ID number and raw OCR excluded from the AI payload.

**Not in scope (phase 2, optional)**: pgvector table `employee_embeddings` (one vector per employee, metadata: user_id, title, skills) refreshed at the end of `process-cv`, used only when the router detects a semantic "find people who…" question.
