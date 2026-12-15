import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { openAIChat } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SCHEMA_CONTEXT = `
You are an SQL expert for an HR analytics database. Generate PostgreSQL queries based on natural language questions.

## Database Schema

### Primary Data Tables (USE THESE FIRST - they have real data)

**employee_results** - CV processing results with JSONB structured data
- id (uuid, PK)
- user_id (uuid, FK to auth.users)
- structured_data (jsonb) - Contains ALL extracted CV data including:
  - 'Identity & Contact' -> 'Full legal name', 'Preferred name', 'Date of birth' ('YYYY-MM-DD'), 'Age', 'Gender', 'Nationality', 'Email'->'Work'/'Personal', 'Phone', 'Address'->'City'/'Governorate/State'/'Country'
    IMPORTANT: date of birth, age, gender and nationality live HERE, not under 'Personal'.
  - 'Role & Employment' -> 'Current job title', 'Current employer', 'Department', 'Start date'
  - 'Career History' (array) -> Each entry has 'Company', 'Title', 'Start date', 'End date', 'Responsibilities'
    - Start date and End date are in 'YYYY-MM-DD' format or 'Present' for current roles
  - 'Skills & Tools' -> Contains:
    - 'Technical skills' (array of objects) -> Each has 'Skill' (the skill name) and 'Proficiency (1-5)'
    - 'Business/Soft skills' (array of strings)
    - 'Tools used' (array of strings)
  - 'Education & Credentials' -> 'Degrees' (array), 'Certifications' (array)
  - 'Public Social/Professional' -> 'LinkedIn profile' (url text), 'GitHub' (url text), 'GitHub/Portfolio/Behance' (comma-separated urls), 'All links' (array of {kind,label,url,source})
    IMPORTANT: ALL link / URL / LinkedIn / GitHub questions MUST read from this path. Exact keys matter:
    er.structured_data->'Public Social/Professional'->>'LinkedIn profile'   -- LinkedIn URL
    er.structured_data->'Public Social/Professional'->>'GitHub'             -- GitHub URL
    For "all links" use jsonb_array_elements(er.structured_data->'Public Social/Professional'->'All links') l and l->>'url', l->>'kind'
  - 'Personal' -> 'Languages' (legacy; may also hold 'Nationality'/'Date of birth' on very old rows)
- processing_status (text) - 'pending', 'completed', 'failed'
- created_at, updated_at (timestamp)

**profiles** - Auth-linked user profiles
- id (uuid, PK)
- user_id (uuid, FK to auth.users)
- username (text)
- full_name (text)
- avatar_url (text)

**dim_user** - Employee dimension table
- user_id (uuid, PK)
- auth_user_id (uuid)
- full_name (text)
- email (text)
- job_title (text)
- years_of_experience (integer)

### Querying JSONB Data

**Job title queries:**
\`\`\`sql
-- Get job title from Role & Employment (correct path):
SELECT 
  er.structured_data->'Role & Employment'->>'Current job title' as job_title,
  COUNT(*) as employee_count
FROM employee_results er
WHERE er.structured_data->'Role & Employment'->>'Current job title' IS NOT NULL
  AND er.structured_data->'Role & Employment'->>'Current job title' != 'Not Provided'
GROUP BY job_title
ORDER BY employee_count DESC
\`\`\`

**Years of experience calculation (from Career History):**
\`\`\`sql
-- Calculate total years of experience by summing career history durations:
WITH career_durations AS (
  SELECT 
    er.id,
    er.structured_data->'Role & Employment'->>'Current job title' as job_title,
    COALESCE(
      SUM(
        EXTRACT(YEAR FROM AGE(
          CASE WHEN career->>'End date' = 'Present' THEN CURRENT_DATE 
               ELSE TO_DATE(career->>'End date', 'YYYY-MM-DD') END,
          TO_DATE(career->>'Start date', 'YYYY-MM-DD')
        )) + 
        EXTRACT(MONTH FROM AGE(
          CASE WHEN career->>'End date' = 'Present' THEN CURRENT_DATE 
               ELSE TO_DATE(career->>'End date', 'YYYY-MM-DD') END,
          TO_DATE(career->>'Start date', 'YYYY-MM-DD')
        )) / 12.0
      ), 0
    ) as years_experience
  FROM employee_results er,
       jsonb_array_elements(er.structured_data->'Career History') as career
  WHERE career->>'Start date' IS NOT NULL 
    AND career->>'Start date' != 'Not Provided'
  GROUP BY er.id, job_title
)
SELECT job_title, ROUND(AVG(years_experience)::numeric, 1) as avg_years_experience
FROM career_durations
WHERE job_title IS NOT NULL AND job_title != 'Not Provided'
GROUP BY job_title
ORDER BY avg_years_experience DESC
\`\`\`

**Skills queries (list all records):**
\`\`\`sql
-- List all employees with a skill (show every record, not unique):
SELECT er.id, er.created_at, 
       COALESCE(er.structured_data->'Identity & Contact'->>'Full legal name', p.full_name) as employee_name,
       skill->>'Skill' as skill_name, 
       skill->>'Proficiency (1-5)' as proficiency
FROM employee_results er
LEFT JOIN profiles p ON p.user_id = er.user_id,
     jsonb_array_elements(er.structured_data->'Skills & Tools'->'Technical skills') as skill
WHERE skill->>'Skill' ILIKE '%python%'
ORDER BY er.created_at DESC
\`\`\`

**Skills aggregate queries (only when asked for counts or unique):**
\`\`\`sql
-- Count employees per technical skill:
SELECT skill->>'Skill' as skill_name, COUNT(*) as employee_count
FROM employee_results, 
     jsonb_array_elements(structured_data->'Skills & Tools'->'Technical skills') as skill
GROUP BY skill->>'Skill'
ORDER BY employee_count DESC
\`\`\`

**Age-based queries (always compute age from 'Identity & Contact' -> 'Date of birth'):**
\`\`\`sql
-- List employees with their current age:
SELECT COALESCE(
         NULLIF(er.structured_data->'Identity & Contact'->>'Preferred name', 'Not Provided'),
         NULLIF(er.structured_data->'Identity & Contact'->>'Full legal name', 'Not Provided'),
         NULLIF(er.structured_data->'Identity & Contact'->>'cv_name', 'Not Provided'),
         p.full_name, p.username, 'Unknown'
       ) as employee_name,
       EXTRACT(YEAR FROM AGE((er.structured_data->'Identity & Contact'->>'Date of birth')::date))::int as age,
       er.id, er.created_at
FROM employee_results er
LEFT JOIN profiles p ON p.user_id = er.user_id
WHERE er.structured_data->'Identity & Contact'->>'Date of birth' ~ '^\\d{4}-\\d{2}-\\d{2}$'
ORDER BY age DESC
LIMIT 100
\`\`\`

**Nationality queries:**
\`\`\`sql
SELECT structured_data->'Identity & Contact'->>'Nationality' as nationality, COUNT(*) as count
FROM employee_results
WHERE structured_data->'Identity & Contact'->>'Nationality' IS NOT NULL
GROUP BY nationality
\`\`\`

### Star Schema Tables (fallback - may be empty)
**dim_skill**, **dim_skill_category**, **dim_location**, **fact_user_skill**, **user_roles**

## Rules
1. ONLY generate SELECT queries. Never INSERT, UPDATE, DELETE, DROP, or ALTER.
2. ALWAYS use 'Skills & Tools' path for skills queries (not 'Skills')
3. For age/gender/nationality/date-of-birth queries, ALWAYS use the 'Identity & Contact' path (never 'Personal'), and compute age with AGE(...) rather than reading the stored 'Age' value
4. Use ILIKE for case-insensitive text matching
5. Always use table aliases for clarity
6. Limit results to 100 rows unless specifically asked for more
7. **DO NOT use DISTINCT or GROUP BY unless explicitly asked for "unique" results** - show ALL records including duplicates
8. For listing employees, include er.id and er.created_at to distinguish duplicate records
9. Return results that can be easily visualized as charts
10. When a query returns one label column plus one numeric column (e.g. employee name + age), set chartType to "bar" so it renders as a chart
11. **NEVER return raw UUIDs (user_id, er.id, auth_user_id) as the label/first column of a result.** Any per-employee result MUST have a human-readable name as its first column, built exactly like this:
\`\`\`sql
COALESCE(
  NULLIF(er.structured_data->'Identity & Contact'->>'Preferred name', 'Not Provided'),
  NULLIF(er.structured_data->'Identity & Contact'->>'Full legal name', 'Not Provided'),
  NULLIF(er.structured_data->'Identity & Contact'->>'cv_name', 'Not Provided'),
  p.full_name, p.username, 'Unknown'
) AS employee_name
\`\`\`
   Always LEFT JOIN profiles p ON p.user_id = er.user_id to make this possible. UUIDs may only appear as extra trailing columns, never as the chart label.

## Response Format
You must respond with valid JSON only, no markdown, no code blocks:
{
  "sql": "SELECT ... FROM ...",
  "chartType": "bar|pie|table|metric|line",
  "description": "Brief explanation of what the query returns",
  "title": "Short title for the result"
}

chartType guidelines:
- "metric": Single number result (counts, averages)
- "bar": Comparing categories (skills by count, age groups, departments) - USE THIS FOR DISTRIBUTIONS
- "pie": Distribution/percentages (max 8 slices) - good for nationality, department breakdowns
- "table": List of records or detailed data with many columns
- "line": Time-series data (trends over time)

IMPORTANT: For questions about age distribution, employee counts by category, skills distribution - always use "bar" chart.
`;

// ---------------- Helpers for person mode ----------------

async function callAI(apiKey: string, system: string, user: string): Promise<string> {
  const res = await openAIChat(
    apiKey,
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { temperature: 0.1 },
  );
  if (!res.ok) {
    const t = await res.text();
    console.error("OpenAI error:", res.status, t);
    if (res.status === 429) throw new Error("Rate limit exceeded. Please try again later.");
    if (res.status === 402) throw new Error("OpenAI billing is unavailable. Please check the OpenAI account.");
    throw new Error("AI request failed");
  }
  const d = await res.json();
  return d.choices?.[0]?.message?.content ?? "";
}

function parseJsonLoose(text: string): any {
  let c = text.trim();
  if (c.startsWith("```json")) c = c.slice(7);
  else if (c.startsWith("```")) c = c.slice(3);
  if (c.endsWith("```")) c = c.slice(0, -3);
  c = c.trim();
  try {
    return JSON.parse(c);
  } catch {
    const m = c.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* fall through */
      }
    }
    return null;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Replace employee_results.id / user_id UUIDs in result rows with the employee's display name.
// deno-lint-ignore no-explicit-any
async function humanizeUuids(client: any, rows: any[]): Promise<any[]> {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  const uuids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    for (const v of Object.values(row)) if (typeof v === "string" && UUID_RE.test(v)) uuids.add(v.toLowerCase());
  }
  if (uuids.size === 0) return rows;

  const ids = [...uuids];
  const [{ data: results }, { data: profiles }] = await Promise.all([
    client
      .from("employee_results")
      .select("id,user_id,structured_data")
      .or(`id.in.(${ids.join(",")}),user_id.in.(${ids.join(",")})`),
    client.from("profiles").select("user_id,full_name,username").in("user_id", ids),
  ]);

  const nameByUuid = new Map<string, string>();
  const clean = (v: unknown) => (typeof v === "string" && v.trim() && v !== "Not Provided" ? v.trim() : null);
  for (const p of profiles || []) {
    const n = clean(p.full_name) || clean(p.username);
    if (n) nameByUuid.set(String(p.user_id).toLowerCase(), n);
  }
  for (const r of results || []) {
    const ic = r.structured_data?.["Identity & Contact"] || {};
    const n =
      clean(ic["Preferred name"]) ||
      clean(ic["cv_name"]) ||
      clean(ic["Full legal name"]) ||
      nameByUuid.get(String(r.user_id).toLowerCase()) ||
      clean(ic["username"]);
    if (n) {
      nameByUuid.set(String(r.id).toLowerCase(), n);
      nameByUuid.set(String(r.user_id).toLowerCase(), n);
    }
  }
  if (nameByUuid.size === 0) return rows;

  const hasNameCol = (row: Record<string, unknown>) =>
    Object.entries(row).some(
      ([k, v]) => /name|employee/i.test(k) && typeof v === "string" && !UUID_RE.test(v) && v.trim(),
    );

  return rows.map((row) => {
    if (!row || typeof row !== "object") return row;
    const out: Record<string, unknown> = {};
    const nameAlready = hasNameCol(row);
    for (const [k, v] of Object.entries(row)) {
      if (typeof v === "string" && UUID_RE.test(v)) {
        const name = nameByUuid.get(v.toLowerCase());
        if (name) {
          if (nameAlready) continue; // drop redundant id column
          out[/user_id|^id$|result_id/i.test(k) ? "employee_name" : k] = name;
          continue;
        }
      }
      out[k] = v;
    }
    return out;
  });
}

async function routeIntent(
  apiKey: string,
  question: string,
): Promise<{ mode: "person" | "aggregate"; person_name?: string; ask?: string }> {
  const system = `You classify HR analytics questions. Respond with JSON only.
If the question is about ONE specific named person (summary, profile, linkedin, github, skills, education, age, contact, experience of "<name>"), answer:
{"mode":"person","person_name":"<the person's name exactly as written>","ask":"<what is being asked about them, short>"}
Otherwise (counts, distributions, lists of many employees, comparisons, filters by skill, etc.) answer:
{"mode":"aggregate"}`;
  try {
    const out = parseJsonLoose(await callAI(apiKey, system, question));
    if (out?.mode === "person" && typeof out.person_name === "string" && out.person_name.trim().length >= 2) {
      return {
        mode: "person",
        person_name: out.person_name.trim(),
        ask: typeof out.ask === "string" ? out.ask : undefined,
      };
    }
  } catch (e) {
    console.error("routeIntent failed, falling back to aggregate:", e);
  }
  return { mode: "aggregate" };
}

// deno-lint-ignore no-explicit-any
async function loadEmployeeContext(client: any, resultId: string, userId: string) {
  const [{ data: result }, { data: sources }] = await Promise.all([
    client
      .from("employee_results")
      .select("structured_data, field_sources, created_at, updated_at")
      .eq("id", resultId)
      .maybeSingle(),
    client.from("employee_sources").select("source_type, file_name, parsed_json, captured_at").eq("user_id", userId),
  ]);
  // deno-lint-ignore no-explicit-any
  const sd: any = structuredClone(result?.structured_data ?? {});
  // Strip sensitive identifiers before sending to the model
  if (sd["Identity & Contact"]) {
    delete sd["Identity & Contact"]["National ID number & issuer"];
    delete sd["Identity & Contact"]["National ID expiry"];
    delete sd["Identity & Contact"]["Passport number & expiry"];
  }
  delete sd["Emergency & Payroll-lite"];
  delete sd["Compliance & Security"];
  delete sd["Health & Safety"];
  // deno-lint-ignore no-explicit-any
  const pool = (sources || []).map((s: any) => {
    const pj = structuredClone(s.parsed_json ?? {});
    delete pj.national_id;
    delete pj.nationalId;
    delete pj.raw_text;
    delete pj.rawText;
    return { source: s.source_type, file: s.file_name, captured_at: s.captured_at, facts: pj };
  });
  return { profile: sd, field_sources: result?.field_sources ?? null, sources: pool, last_updated: result?.updated_at };
}

type StoredLink = { url: string; kind: string; label: string; source: string };

function collectStoredLinks(ctx: any): StoredLink[] {
  const links = new Map<string, StoredLink>();
  const add = (value: any, fallbackKind = "other", fallbackSource = "resolved profile") => {
    const url = typeof value === "string" ? value.trim() : String(value?.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) return;
    const kind = String(value?.kind ?? fallbackKind).toLowerCase();
    const key = url
      .toLowerCase()
      .replace(/^https:\/\/www\./, "https://")
      .replace(/\/$/, "");
    if (!links.has(key)) {
      links.set(key, {
        url,
        kind,
        label: String(value?.label ?? (kind === "linkedin" ? "LinkedIn" : kind === "github" ? "GitHub" : "Link")),
        source: String(value?.source ?? fallbackSource),
      });
    }
  };

  const professional = ctx?.profile?.["Public Social/Professional"] ?? {};
  add(professional["LinkedIn profile"], "linkedin");
  add(professional.LinkedIn, "linkedin");
  add(professional.GitHub, "github");
  if (Array.isArray(professional["All links"])) {
    for (const link of professional["All links"]) add(link);
  }

  for (const source of ctx?.sources ?? []) {
    const sourceName = String(source?.source ?? "saved source");
    const sourceLinks = source?.facts?.links;
    if (Array.isArray(sourceLinks)) {
      for (const link of sourceLinks) add(link, "other", sourceName);
    }
  }
  return [...links.values()];
}

function answerStoredLinkQuestion(question: string, employeeName: string, ctx: any) {
  const q = question.toLowerCase();
  const requestedKind = q.includes("linkedin") ? "linkedin" : q.includes("github") ? "github" : null;
  if (!requestedKind) return null;

  const links = collectStoredLinks(ctx).filter((link) => link.kind === requestedKind);
  if (links.length === 0) {
    return {
      answer: `${requestedKind === "linkedin" ? "LinkedIn" : "GitHub"} is not provided in **${employeeName}**'s saved data pool.`,
      facts: { name: employeeName, linkedin: "", github: "", summary: `No saved ${requestedKind} profile was found.` },
    };
  }

  // The resolver stores the employee's own profile first. Avoid returning company,
  // school, project, or other links collected from scraped page content.
  const link = links[0];
  const label = requestedKind === "linkedin" ? "LinkedIn profile" : "GitHub profile";
  return {
    answer: `**${employeeName}'s ${label}:** [${link.url}](${link.url})\n\nSource: saved **${link.source}** data pool.`,
    facts: {
      name: employeeName,
      linkedin: requestedKind === "linkedin" ? link.url : "",
      github: requestedKind === "github" ? link.url : "",
      summary: `${label} retrieved from the saved employee data pool.`,
    },
  };
}

async function answerFromProfile(apiKey: string, question: string, ask: string, ctx: unknown) {
  const system = `You are an HR assistant. Answer the HR manager's question about ONE employee using ONLY the JSON profile provided.
Rules:
- Never invent facts. If something is not in the data, say it is not provided.
- Return links (LinkedIn, GitHub, portfolio) verbatim as markdown links.
- "Not Provided" values mean missing.
- Write in clear, friendly markdown. For a summary: 1-2 short paragraphs + a bullet list (role, employer, age, education, top skills, links). For a specific question, answer directly in 1-3 sentences.
- Never mention national ID numbers, passports, or raw OCR text.
Respond with JSON only:
{"answer":"<markdown>","facts":{"name":"","title":"","employer":"","linkedin":"","github":"","summary":"<one sentence>"}}`;
  const user = `Question: ${question}\nFocus: ${ask}\n\nEmployee data (JSON):\n${JSON.stringify(ctx).slice(0, 60000)}`;
  const raw = await callAI(apiKey, system, user);
  const parsed = parseJsonLoose(raw);
  if (parsed?.answer) return { answer: String(parsed.answer), facts: parsed.facts ?? null };
  return { answer: raw || "I couldn't produce an answer from the stored profile.", facts: null };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string") {
      return new Response(JSON.stringify({ error: "Question is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get auth header to validate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Authorization required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate user has admin or hr_manager role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid authentication" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check user role using service client
    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: roles, error: rolesError } = await serviceClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      console.error("Role check error:", rolesError);
      return new Response(JSON.stringify({ error: "Failed to verify permissions" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userRoles = roles?.map((r) => r.role) || [];
    const hasAccess = userRoles.includes("admin") || userRoles.includes("hr_manager");

    if (!hasAccess) {
      return new Response(JSON.stringify({ error: "Access denied. Admin or HR Manager role required." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Direct OpenAI for routing, query generation, and employee answers.
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // ---------- Stage 1: intent routing ----------
    const routed = await routeIntent(OPENAI_API_KEY, question);
    console.log("Intent:", JSON.stringify(routed));

    if (routed.mode === "person" && routed.person_name) {
      const { data: candidates, error: searchError } = await serviceClient.rpc("search_employees", {
        term: routed.person_name,
        max_results: 5,
      });
      if (searchError) {
        console.error("search_employees error:", searchError);
        throw new Error("Employee search failed");
      }
      const list = (candidates || []) as Array<{
        result_id: string;
        user_id: string;
        display_name: string;
        job_title: string | null;
        employer: string | null;
        score: number;
      }>;

      if (list.length === 0) {
        return json({
          mode: "person",
          answer: `I couldn't find an employee matching **${routed.person_name}**. Try the full name as it appears on the CV or LinkedIn.`,
          candidates: [],
          data: [],
          sql: null,
          chartType: "table",
          description: "",
          title: "No match",
        });
      }

      const best = list[0];
      const second = list[1];
      const ambiguous = second && best.score - second.score < 0.15 && best.user_id !== second.user_id;
      if (ambiguous) {
        return json({
          mode: "person",
          answer: `I found several employees that could match **${routed.person_name}**. Which one do you mean?`,
          candidates: list.map((c) => ({
            userId: c.user_id,
            name: c.display_name,
            title: c.job_title,
            employer: c.employer,
          })),
          data: [],
          sql: null,
          chartType: "table",
          description: "",
          title: "Did you mean…",
        });
      }

      const profile = await loadEmployeeContext(serviceClient, best.result_id, best.user_id);
      const answer =
        answerStoredLinkQuestion(question, best.display_name, profile) ??
        (await answerFromProfile(OPENAI_API_KEY, question, routed.ask || question, profile));
      return json({
        mode: "person",
        answer: answer.answer,
        facts: answer.facts,
        matchedEmployee: {
          userId: best.user_id,
          name: best.display_name,
          title: best.job_title,
          employer: best.employer,
        },
        candidates: [],
        data: [],
        sql: null,
        chartType: "table",
        description: answer.facts?.summary || "",
        title: `Profile: ${best.display_name}`,
      });
    }

    const aiResponse = await openAIChat(
      OPENAI_API_KEY,
      [
        { role: "system", content: SCHEMA_CONTEXT },
        { role: "user", content: question },
      ],
      { temperature: 0.1 },
    );

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(
          JSON.stringify({ error: "OpenAI billing is unavailable. Please check the OpenAI account." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const errorText = await aiResponse.text();
      console.error("OpenAI error:", aiResponse.status, errorText);
      throw new Error("Failed to generate query");
    }

    const aiData = await aiResponse.json();
    const aiContent = aiData.choices?.[0]?.message?.content;

    if (!aiContent) {
      throw new Error("No response from AI");
    }

    // Parse AI response - handle potential markdown code blocks
    let parsedResponse;
    try {
      // Remove markdown code blocks if present
      let cleanContent = aiContent.trim();
      if (cleanContent.startsWith("```json")) {
        cleanContent = cleanContent.slice(7);
      } else if (cleanContent.startsWith("```")) {
        cleanContent = cleanContent.slice(3);
      }
      if (cleanContent.endsWith("```")) {
        cleanContent = cleanContent.slice(0, -3);
      }
      parsedResponse = JSON.parse(cleanContent.trim());
    } catch (e) {
      console.error("Failed to parse AI response:", aiContent);
      throw new Error("Failed to parse AI response");
    }

    const { sql, chartType, description, title } = parsedResponse;

    if (!sql) {
      throw new Error("No SQL query generated");
    }

    // Validate SQL is read-only - use word boundary checks to avoid false positives
    const sqlUpper = sql.toUpperCase().trim();
    console.log("Generated SQL:", sql.substring(0, 100)); // Log first 100 chars for debugging

    const dangerousKeywords = ["INSERT", "DELETE", "DROP", "ALTER", "CREATE", "TRUNCATE", "GRANT", "REVOKE"];

    // Check for dangerous keywords as whole words (not inside column names like 'updated_at')
    for (const keyword of dangerousKeywords) {
      const regex = new RegExp(`\\b${keyword}\\b`);
      if (regex.test(sqlUpper)) {
        return new Response(JSON.stringify({ error: `Query contains forbidden keyword: ${keyword}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Special check for UPDATE - only block if it's "UPDATE tablename SET" pattern (not just the word UPDATE)
    if (/\bUPDATE\s+\w+\s+SET\b/.test(sqlUpper)) {
      return new Response(JSON.stringify({ error: "UPDATE statements are not allowed" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Allow SELECT and WITH (for CTEs - Common Table Expressions)
    if (!sqlUpper.startsWith("SELECT") && !sqlUpper.startsWith("WITH")) {
      console.error("Invalid SQL start:", sqlUpper.substring(0, 50));
      return new Response(JSON.stringify({ error: "Query must be a SELECT statement" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Execute query with service role (bypasses RLS for analytics)
    const { data: queryResult, error: queryError } = await serviceClient.rpc("execute_readonly_query", {
      query_text: sql,
    });

    // If RPC doesn't exist, try raw query approach
    let resultData;
    if (queryError?.message?.includes("function") || queryError?.code === "PGRST202") {
      // Fallback: Execute query directly (limited to service role)
      const { data, error } = await serviceClient.from("dim_user").select("*").limit(0);

      // Use a workaround with rpc for raw SQL - this requires a function
      // For now, let's use individual table queries based on what the AI wants
      console.log("RPC not available, query:", sql);

      // Execute the query using Postgres connection
      const response = await fetch(`${supabaseUrl}/rest/v1/rpc/execute_readonly_query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${supabaseServiceKey}`,
          apikey: supabaseServiceKey,
        },
        body: JSON.stringify({ query_text: sql }),
      });

      if (!response.ok) {
        // If the function doesn't exist, we need to create it or use alternative approach
        // For now, return a message explaining this
        return new Response(
          JSON.stringify({
            error: "Query execution not yet configured. Please run the database migration to enable custom queries.",
            sql: sql,
            chartType: chartType || "table",
            description: description || "",
            title: title || "Query Result",
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      resultData = await response.json();
    } else if (queryError) } else if (queryError) {
  console.error("Query execution failed:", {
    message: queryError.message,
    code: queryError.code,
    details: queryError.details,
    hint: queryError.hint,
    generatedSQL: sql,
  });

  return new Response(
    JSON.stringify({
      error: "Database query execution failed",
      code: queryError.code,
      details: queryError.details,
    }),
    {
      status: 400,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    }
  );
} else {
      resultData = queryResult;
    }

    // Normalize: the RPC may return a jsonb array, a set of jsonb rows, or null
    if (Array.isArray(resultData) && resultData.length === 1 && Array.isArray(resultData[0])) {
      resultData = resultData[0];
    }
    if (resultData && !Array.isArray(resultData)) resultData = [resultData];
    if (!resultData) resultData = [];

    // Deterministic safety net: never surface raw employee UUIDs — swap them for names
    resultData = await humanizeUuids(serviceClient, resultData);

    return new Response(
      JSON.stringify({
        data: resultData,
        sql: sql,
        chartType: chartType || "table",
        description: description || "",
        title: title || "Query Result",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Analytics chat error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
