import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SCHEMA_CONTEXT = `
You are an SQL expert for an HR analytics database. Generate PostgreSQL queries based on natural language questions.

## Database Schema

### Star Schema Tables

**dim_user** - Employee profiles
- user_id (uuid, PK)
- auth_user_id (uuid, FK to auth.users)
- full_name (text)
- email (text)
- job_title (text)
- years_of_experience (integer)
- profile_photo_url (text)
- linkedin_url (text)
- created_at, updated_at (timestamp)

**dim_skill** - Skills catalog
- skill_id (uuid, PK)
- skill_name (text)
- category_id (uuid, FK to dim_skill_category)
- description (text)
- created_at (timestamp)

**dim_skill_category** - Skill groupings
- category_id (uuid, PK)
- category_name (text) - e.g., "Programming", "Data Science", "Finance"
- description (text)
- icon (text)
- created_at (timestamp)

**dim_location** - Geographic data
- location_id (uuid, PK)
- country (text)
- city (text)
- area (text)
- timezone (text)
- created_at (timestamp)

**fact_user_skill** - User-skill relationships (fact table)
- id (uuid, PK)
- user_id (uuid, FK to dim_user)
- skill_id (uuid, FK to dim_skill)
- location_id (uuid, FK to dim_location)
- proficiency_level (integer, 1-5)
- years_of_experience (numeric)
- is_primary_skill (boolean)
- source (text) - 'cv', 'linkedin', 'manual'
- extracted_at (timestamp)

### Operational Tables

**profiles** - Auth-linked user profiles
- id (uuid, PK)
- user_id (uuid, FK to auth.users)
- username (text)
- full_name (text)
- avatar_url (text)
- created_at, updated_at (timestamp)

**employee_results** - CV processing results
- id (uuid, PK)
- user_id (uuid, FK to auth.users)
- structured_data (jsonb) - Contains extracted CV data
- processing_status (text) - 'pending', 'completed', 'failed'
- created_at, updated_at (timestamp)

**user_roles** - Role assignments
- id (uuid, PK)
- user_id (uuid, FK to auth.users)
- role (app_role enum: 'admin', 'hr_manager', 'employee')
- created_at (timestamp)

## Key Relationships
- fact_user_skill.user_id -> dim_user.user_id
- fact_user_skill.skill_id -> dim_skill.skill_id
- fact_user_skill.location_id -> dim_location.location_id
- dim_skill.category_id -> dim_skill_category.category_id

## Rules
1. ONLY generate SELECT queries. Never INSERT, UPDATE, DELETE, DROP, or ALTER.
2. Use ILIKE for case-insensitive text matching
3. Always use table aliases for clarity
4. Limit results to 100 rows unless specifically asked for more
5. For counting employees with skills, use COUNT(DISTINCT user_id)
6. Return results that can be easily visualized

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
- "bar": Comparing categories (skills by count, departments)
- "pie": Distribution/percentages (max 8 slices)
- "table": List of records or detailed data
- "line": Time-series data
`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string") {
      return new Response(
        JSON.stringify({ error: "Question is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get auth header to validate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Authorization required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate user has admin or hr_manager role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid authentication" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check user role using service client
    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: roles, error: rolesError } = await serviceClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (rolesError) {
      console.error("Role check error:", rolesError);
      return new Response(
        JSON.stringify({ error: "Failed to verify permissions" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userRoles = roles?.map((r) => r.role) || [];
    const hasAccess = userRoles.includes("admin") || userRoles.includes("hr_manager");

    if (!hasAccess) {
      return new Response(
        JSON.stringify({ error: "Access denied. Admin or HR Manager role required." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Call Lovable AI to generate SQL
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: SCHEMA_CONTEXT },
          { role: "user", content: question },
        ],
        temperature: 0.1,
      }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (aiResponse.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits to continue." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await aiResponse.text();
      console.error("AI Gateway error:", aiResponse.status, errorText);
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

    // Validate SQL is read-only
    const sqlUpper = sql.toUpperCase().trim();
    const dangerousKeywords = ["INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "TRUNCATE", "GRANT", "REVOKE"];
    
    for (const keyword of dangerousKeywords) {
      if (sqlUpper.includes(keyword)) {
        return new Response(
          JSON.stringify({ error: "Only SELECT queries are allowed for analytics" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    if (!sqlUpper.startsWith("SELECT")) {
      return new Response(
        JSON.stringify({ error: "Query must be a SELECT statement" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Execute query with service role (bypasses RLS for analytics)
    const { data: queryResult, error: queryError } = await serviceClient.rpc(
      "execute_readonly_query",
      { query_text: sql }
    ).maybeSingle();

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
          "Authorization": `Bearer ${supabaseServiceKey}`,
          "apikey": supabaseServiceKey,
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
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      resultData = await response.json();
    } else if (queryError) {
      console.error("Query execution error:", queryError);
      return new Response(
        JSON.stringify({ error: "Failed to execute query. Please try rephrasing your question." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      resultData = queryResult;
    }

    return new Response(
      JSON.stringify({
        data: resultData,
        sql: sql,
        chartType: chartType || "table",
        description: description || "",
        title: title || "Query Result",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Analytics chat error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
