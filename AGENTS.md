# Project rules
- Employee intake sends a CV and optional supporting documents, not National ID scans; retain historical ID sources for compatibility.
- Employee review and results omit National ID-specific fields and the ID legend entry; keep shared identity fields for CV and LinkedIn data.
- Supporting originals stay in the private employee-documents bucket under the authenticated user's folder, and parsed facts are retained per document in the supporting data-pool row so multiple uploads are not lost.
- Supporting facts are a fallback for profile scalars and are merged into education, skills, career, and links; preserve CV and LinkedIn priority.
- Employee source extraction calls OpenAI directly with the server-only OPENAI_API_KEY and the same model as the other direct extraction functions; preserve prompts and resolver output shapes when changing providers.
- All runtime AI operations use direct OpenAI with server-only OPENAI_API_KEY; analytics and voice share provider configuration in _shared/openai.ts to prevent provider drift while preserving query authorization and response shapes.
- Keep validation and deterministic document-resolution tests in src/test and run them with Vitest.
- Use BrandLogo for the supplied TASAMA artwork; app-wide indigo/gold colors live in semantic CSS tokens, so all screens inherit the brand without changing their logic.
- Keep execute_readonly_query executable only by service_role (and its owner); client analytics must use the role-checked execute_analytics_query wrapper to prevent direct RLS bypass.
