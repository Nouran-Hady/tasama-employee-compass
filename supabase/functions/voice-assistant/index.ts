import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_AUDIO_SIZE = 10 * 1024 * 1024;
const MAX_TEXT_LENGTH = 5000;
const MAX_HISTORY = 12;
const AI_URL = "https://ai.gateway.lovable.dev/v1";
const CHAT_MODEL = "google/gemini-3.7-flash";

type Role = "admin" | "hr_manager" | "employee";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// ---------------------------------------------------------------------------
// App knowledge the assistant can answer questions from
// ---------------------------------------------------------------------------
const APP_GUIDE = `
KYE (Know Your Employee) — HR onboarding & employee-profile platform.

PAGES
- "/" Landing page (public).
- "/auth" Sign in / sign up. The System Username chosen at sign-up is the primary identifier.
- "/employee/intake" Employee Intake (employees). 5 stages: 1 Upload (CV PDF/image + Egyptian National ID front/back), 2 LinkedIn (paste profile URL), 3 Process (Azure Document Intelligence OCR on CV & ID, LinkedIn scraping, AI extraction), 4 Review (check & fix extracted fields, see which source each value came from, pick alternatives), 5 Submit (saves the profile).
- "/my-profile" My Profile (everyone). Tabs: profile sections (Identity & Contact, Role & Employment, Education & Credentials, Skills & Tools, Career History, Public Social/Professional, ...), Documents (all uploaded files for the employee, view/download), Sources (data pool: CV, ID front/back, LinkedIn facts). Has an Edit button to change any field manually; "Re-fill from saved sources" re-runs the resolver; "Update my data (start over)" re-uploads.
- "/results" Legacy results/edit page.
- "/admin" HR Dashboard (hr_manager/admin): stats cards, skills charts, experience analytics, employee table (click a row for details incl. Documents & Sources), Excel export, and the "Ask AI" analytics assistant (natural-language questions -> charts/tables or a written summary about a named employee; results can be saved).
- "/admin/analytics" Customized analytics, "/admin/saved" Saved analytics, "/admin/users" User management (assign roles: admin, hr_manager, employee), "/admin/profile" HR's own profile.
- "/egyptian-id-decoder" Public tool: paste a 14-digit Egyptian National ID to get DOB, age, gender, governorate.

ROLES
- employee: can only see and edit their own profile, intake and documents.
- hr_manager / admin: see all employees, dashboard, analytics; admin also manages roles.

DATA RULES
- Date of birth, age, gender, nationality and governorate come deterministically from the 14-digit National ID and cannot be overridden by the CV.
- Source priority: legal name ID > CV > LinkedIn; preferred name LinkedIn > CV; job title LinkedIn > CV.
- Ages are computed live from Date of birth.
- All links found in the CV/LinkedIn (LinkedIn, GitHub, portfolio...) are saved under "Public Social/Professional" -> "All links".
- Documents are stored privately per employee; HR can view them from the employee table.

TROUBLESHOOTING
- Old data appearing in intake: use "Update my data (start over)" on the Review step or clear the browser session.
- Processing failed: check the CV is a readable PDF/image under 10 MB and the ID photos are sharp; retry.
- LinkedIn not fetched: make sure the URL is a public profile like https://linkedin.com/in/handle.
- Can't see HR dashboard: your role is employee; an admin must change it in User management.
`;

const SECTIONS_SCHEMA = `
EDITABLE PROFILE SECTIONS (exact keys of structured_data; use dotted paths for nested keys):
- "Identity & Contact": "Full legal name", "Preferred name", "Date of birth", "Nationality", "Phone", "Email.Personal", "Email.Work", "Address.City", "Address.Governorate/State", "Address.Country", "Address.Postal Code", "National ID number & issuer", "National ID expiry", "Passport number & expiry", "Gender"
- "Role & Employment": "Current job title", "Current company", "Department", "Manager", "Employment type", "Start date", "Work location", "Shift", "Probation end date", "Work eligibility / visa status"
- "Education & Credentials": "Degrees" (array), "Certifications" (array), "Licenses/Regulatory Registrations" (array)
- "Skills & Tools": "Technical skills" (array of {Skill, Proficiency}), "Business/Soft skills" (array of strings), "Tools used" (array of strings)
- "Public Social/Professional": "LinkedIn profile", "GitHub", "GitHub/Portfolio/Behance"
- "Personal": "Marital status", "Religion", "Dependents count", "Accessibility accommodations needed"
- "Availability & Work Patterns": "Preferred working hours/timezone", "Travel readiness %", "On-call eligibility"
- "Emergency & Payroll-lite": "Emergency contacts", "Bank details", "Tax ID"
ALIASES: "national id" -> "National ID number & issuer"; "job title"/"position"/"role" -> "Current job title"; "company"/"employer" -> "Current company"; "personal email" -> "Email.Personal"; "work email" -> "Email.Work"; "city" -> "Address.City"; "governorate"/"state" -> "Address.Governorate/State"; "country" -> "Address.Country"; "linkedin" -> "LinkedIn profile"; "github" -> "GitHub"; "nickname" -> "Preferred name".
For array fields (skills, tools) the value may be "add: X" to append or "remove: X" to remove an item.
`;

function buildSystemPrompt(role: Role, page: string, profile: Record<string, unknown> | null, displayName: string, canEditOthers = false) {
  const isHR = role === "admin" || role === "hr_manager";

  const profileText = profile ? JSON.stringify(compactProfile(profile)).slice(0, 6000) : "No profile yet (employee has not completed intake).";
  return `You are the KYE in-app assistant. You help ${isHR ? "an HR manager/admin" : "an employee"} named "${displayName}" use the app, answer questions about how it works, and update profile fields on request.
The user is currently on page "${page}".

${APP_GUIDE}
${SECTIONS_SCHEMA}

THE USER'S OWN PROFILE DATA (structured_data):
${profileText}

RESPOND WITH EXACTLY ONE JSON OBJECT, one of:
1) Answer / help / question about their data:
   {"action":"chat","message":"..."}
2) Take the user to a page:
   {"action":"navigate","path":"/my-profile","message":"..."}
3) Change a profile field (only when the user clearly states the new value):
   {"action":"edit","section":"Role & Employment","field":"Current job title","value":"AI Engineer","message":"Updated your job title to AI Engineer."${canEditOthers ? ',"employee":"<employee name if the admin is editing someone else, otherwise omit>"' : ""}}

RULES
- Answer questions about the user's own data from THE USER'S OWN PROFILE DATA above; if a value is missing say it is not provided and how to add it.
- ${canEditOthers ? "As an admin, you may edit any employee: include \"employee\" with the name they mentioned. Without a name, edit the admin's own profile." : isHR ? "You may view all employees, but you can only EDIT your own profile. If asked to change someone else's data, explain that only an admin can do that." : "Employees can only edit their own profile. If they ask about other employees, explain that only HR can see that."}
- Never edit Date of birth, Age, Gender or Nationality — these come from the National ID; explain that instead.
- If the value or field is ambiguous, ask a short clarifying question with action "chat" instead of guessing.
- Keep messages short, friendly and plain-language (2-4 sentences). Use the same language the user writes in (English or Arabic).
- Only navigate to paths listed in PAGES${isHR ? "" : " that employees can access (never /admin*)"}.`;
}

function compactProfile(p: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === "Compliance & Security" || k === "Health & Safety" || k === "Emergency & Payroll-lite") continue;
    if (k === "Public Social/Professional" && v && typeof v === "object") {
      const { ["All links"]: links, ...rest } = v as Record<string, unknown>;
      out[k] = { ...rest, "All links": Array.isArray(links) ? links.slice(0, 15).map((l: any) => l?.url ?? l) : links };
      continue;
    }
    if (k === "Identity & Contact" && v && typeof v === "object") {
      const { ["National ID number & issuer"]: _nid, ["Passport number & expiry"]: _pp, ...rest } = v as Record<string, unknown>;
      out[k] = rest;
      continue;
    }
    out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Apply an edit to structured_data (supports dotted nested keys and add:/remove: on arrays)
// ---------------------------------------------------------------------------
function applyEdit(data: Record<string, any>, section: string, field: string, value: string) {
  const next = structuredClone(data ?? {});
  if (!next[section] || typeof next[section] !== "object") next[section] = {};
  const parts = field.split(".");
  let node: any = next[section];
  for (const p of parts.slice(0, -1)) {
    if (!node[p] || typeof node[p] !== "object") node[p] = {};
    node = node[p];
  }
  const leaf = parts[parts.length - 1];
  const current = node[leaf];
  const m = /^(add|remove)\s*:\s*(.+)$/i.exec(value.trim());
  if (Array.isArray(current) || m) {
    const arr: any[] = Array.isArray(current) ? [...current] : [];
    const item = (m ? m[2] : value).trim();
    const nameOf = (x: any) => (typeof x === "string" ? x : x?.Skill ?? x?.name ?? x?.Name ?? JSON.stringify(x));
    if (m && m[1].toLowerCase() === "remove") {
      node[leaf] = arr.filter((x) => String(nameOf(x)).toLowerCase() !== item.toLowerCase());
    } else {
      if (!arr.some((x) => String(nameOf(x)).toLowerCase() === item.toLowerCase())) {
        const objectStyle = arr.length > 0 && typeof arr[0] === "object";
        arr.push(objectStyle ? { Skill: item, Proficiency: "Not Provided" } : item);
      }
      node[leaf] = arr;
    }
  } else {
    node[leaf] = value;
  }
  return next;
}

const PROTECTED_FIELDS = ["date of birth", "age", "gender", "nationality"];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return json({ error: "Authentication required" }, 401);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authError || !user) return json({ error: "Invalid or expired token" }, 401);

    let body: { message?: any; action?: string; history?: { role: string; content: string }[]; page?: string };
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid JSON payload" }, 400);
    }
    const { message, action = "process", history = [], page = "/" } = body;
    if (!["transcribe", "synthesize", "process"].includes(action)) return json({ error: "Invalid action" }, 400);

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return json({ error: "Service configuration error" }, 500);

    // ------------------------- transcribe -------------------------
    if (action === "transcribe" && message?.audio) {
      if (typeof message.audio !== "string" || message.audio.length > MAX_AUDIO_SIZE) return json({ error: "Invalid audio" }, 400);
      const binaryString = atob(message.audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
      const formData = new FormData();
      formData.append("file", new Blob([bytes], { type: message.mimeType || "audio/webm" }), message.mimeType?.includes("wav") ? "audio.wav" : "audio.webm");
      formData.append("model", "openai/gpt-4o-mini-transcribe");
      const r = await fetch(`${AI_URL}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: formData });
      if (!r.ok) {
        console.error("transcription failed", r.status, await r.text());
        return json({ error: "Transcription service unavailable" }, 503);
      }
      const t = await r.json();
      return json({ transcription: t.text, type: "transcription" });
    }

    // ------------------------- synthesize -------------------------
    if (action === "synthesize" && message?.text) {
      const text = String(message.text).trim();
      if (!text || text.length > MAX_TEXT_LENGTH) return json({ error: "Invalid text" }, 400);
      const r = await fetch(`${AI_URL}/audio/speech`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai/gpt-4o-mini-tts", input: text, voice: message.voice || "alloy", response_format: "mp3" }),
      });
      if (!r.ok) {
        console.error("tts failed", r.status, await r.text());
        return json({ error: "Text-to-speech service unavailable" }, 503);
      }
      const buf = new Uint8Array(await r.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 32768)));
      return json({ audio: btoa(bin), type: "synthesis" });
    }

    // ------------------------- chat / edit -------------------------
    if (!message || typeof message !== "string") return json({ error: "Message is required" }, 400);
    if (message.length > MAX_TEXT_LENGTH) return json({ error: `Message too long (max ${MAX_TEXT_LENGTH})` }, 400);

    const [{ data: roleRows }, { data: profileRow }, { data: resultRow }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase.from("profiles").select("full_name,username").eq("user_id", user.id).maybeSingle(),
      supabase.from("employee_results").select("id,structured_data").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const roles = (roleRows || []).map((r: any) => r.role as Role);
    const role: Role = roles.includes("admin" as Role) ? ("admin" as Role) : roles.includes("hr_manager" as Role) ? ("hr_manager" as Role) : ("employee" as Role);
    const isHR = role === "admin" || role === "hr_manager";
    // Only admins may edit other people's data. HR managers can view, but edit only their own.
    const canEditOthers = role === "admin";
    const ic = (resultRow?.structured_data as any)?.["Identity & Contact"] || {};
    const displayName = ic["Preferred name"] || profileRow?.full_name || profileRow?.username || user.email || "there";

    const systemPrompt = buildSystemPrompt(role, page, (resultRow?.structured_data as Record<string, unknown>) || null, displayName, canEditOthers);

    const cleanHistory = (Array.isArray(history) ? history : [])
      .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
      .slice(-MAX_HISTORY)
      .map((h) => ({ role: h.role, content: h.content.slice(0, 2000) }));

    const r = await fetch(`${AI_URL}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: "system", content: systemPrompt + "\n\nAlways respond with a single JSON object only." },
          ...cleanHistory,
          { role: "user", content: message },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!r.ok) {
      const txt = await r.text();
      console.error("chat failed", r.status, txt);
      if (r.status === 429) return json({ error: "The assistant is busy, please try again in a moment." }, 429);
      if (r.status === 402) return json({ error: "AI credits are exhausted. Please ask the workspace owner to top up." }, 402);
      return json({ error: "Chat service unavailable" }, 503);
    }
    const data = await r.json();
    const raw = data.choices?.[0]?.message?.content ?? "";
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { action: "chat", message: raw || "Sorry, I didn't catch that. Could you rephrase?" };
    }
    if (!parsed.message) parsed.message = "Done.";

    // Guard navigation for employees
    if (parsed.action === "navigate") {
      const path = String(parsed.path || "");
      if (!path.startsWith("/") || (!isHR && path.startsWith("/admin"))) {
        parsed = { action: "chat", message: "That page is only available to HR managers." };
      }
    }

    // Apply edits server-side
    if (parsed.action === "edit") {
      const section = String(parsed.section || "");
      const field = String(parsed.field || "");
      const value = String(parsed.value ?? "");
      if (!section || !field) {
        parsed = { action: "chat", message: "Which field would you like to change, and to what value?" };
      } else if (PROTECTED_FIELDS.some((f) => field.toLowerCase().includes(f))) {
        parsed = { action: "chat", message: `${field} is derived from the National ID and can't be edited manually. Re-upload your ID on the Intake page if it's wrong.` };
      } else {
        let targetId = resultRow?.id as string | undefined;
        let targetUserId = user.id;
        let targetData = (resultRow?.structured_data as Record<string, any>) || null;
        let targetName = displayName;

        const wantsOther = !!(parsed.employee && String(parsed.employee).trim());
        if (wantsOther && !canEditOthers) {
          // Employees and HR managers may only edit their own data.
          parsed = { action: "chat", message: `You can only change your own profile. Only an admin can edit ${String(parsed.employee).trim()}'s data.` };
        } else if (wantsOther) {
          const { data: cands, error: sErr } = await supabase.rpc("search_employees", { term: String(parsed.employee), max_results: 3 });
          if (sErr) console.error("search_employees", sErr.message);
          const best = cands?.[0];
          if (!best) {
            parsed = { action: "chat", message: `I couldn't find an employee matching "${parsed.employee}".` };
          } else {
            const { data: row } = await supabase.from("employee_results").select("id,structured_data").eq("user_id", best.user_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
            targetId = row?.id;
            targetUserId = best.user_id;
            targetData = (row?.structured_data as Record<string, any>) || null;
            targetName = best.name || String(parsed.employee);
          }
        }

        if (parsed.action === "edit") {
          if (!targetId) {
            parsed = { action: "chat", message: `${targetName === displayName ? "You don't" : `${targetName} doesn't`} have a profile yet. Complete the Employee Intake first, then I can update fields.` };
          } else if (!canEditOthers && targetUserId !== user.id) {
            parsed = { action: "chat", message: "You can only change your own profile." };
          } else {
            const updated = applyEdit(targetData || {}, section, field, value);
            const { data: updRows, error: uErr } = await supabase
              .from("employee_results")
              .update({ structured_data: updated, updated_at: new Date().toISOString() })
              .eq("id", targetId)
              .eq("user_id", targetUserId)
              .select("id");
            if (!uErr && (!updRows || updRows.length === 0)) {
              parsed = { action: "chat", message: "You aren't allowed to change that record." };
            } else if (uErr) {
              console.error("edit failed", uErr.message);
              parsed = { action: "chat", message: "I couldn't save that change. Please try again or edit it from My Profile." };
            } else {
              parsed = { ...parsed, applied: true, employee: targetName, resultId: targetId };
            }
          }
        }
      }
    }

    return json(parsed);
  } catch (error) {
    console.error("Voice Assistant: Unexpected error:", (error as Error).message);
    return json({ error: "An unexpected error occurred" }, 500);
  }
});
