
# AI-Powered Analytics Chatbot Implementation Plan

## Overview
Add a **Text-to-SQL chatbot** to the HR Dashboard that allows admins and HR managers to ask natural language questions like "How many employees have Python skill?" and receive dynamic analytics results displayed as charts or tables.

## How It Works

```text
+-------------------+     +------------------+     +------------------+
|   User Question   | --> |  AI Generates    | --> |  Execute Query   |
|  "How many have   |     |  SQL Query       |     |  Against DB      |
|   Python skill?"  |     |                  |     |                  |
+-------------------+     +------------------+     +------------------+
                                                           |
                                                           v
+-------------------+     +------------------+     +------------------+
|  Display Results  | <-- |  AI Formats      | <-- |  Query Results   |
|  Chart / Table    |     |  Response        |     |  (JSON data)     |
+-------------------+     +------------------+     +------------------+
```

---

## Implementation Tasks

### 1. Create Analytics Chat Edge Function
A new backend function that:
- Receives natural language questions
- Sends database schema context to Lovable AI
- Gets a generated SQL query
- Executes the query safely (read-only)
- Returns formatted results

**File**: `supabase/functions/analytics-chat/index.ts`

**Key Features**:
- Uses Lovable AI Gateway (no extra API key needed)
- Includes full schema documentation in the prompt
- Uses parameterized queries for safety
- Read-only SELECT queries only (no INSERT/UPDATE/DELETE)
- Returns both raw data and suggested visualization type

---

### 2. Create Analytics Chat Component
A chat interface specifically for the HR Dashboard with:
- Input field for questions
- Message history
- Result display (tables, charts)
- Example questions to help users get started

**File**: `src/components/admin/AnalyticsChat.tsx`

**Features**:
- Collapsible chat panel on the dashboard
- Streaming responses for better UX
- Dynamic chart rendering based on data type
- Error handling with helpful messages

---

### 3. Create Dynamic Result Visualizer
A component that intelligently displays query results as:
- Bar charts (for counts by category)
- Pie charts (for distributions)
- Tables (for detailed lists)
- Single metrics (for simple counts)

**File**: `src/components/admin/QueryResultDisplay.tsx`

---

### 4. Update Admin Dashboard
Add the analytics chat to the HR Dashboard page.

**File**: `src/pages/AdminDashboard.tsx`

---

## Database Schema for AI Context

The AI will receive this schema information to generate accurate queries:

### Star Schema Tables
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `dim_user` | Employee profiles | user_id, full_name, email, job_title, years_of_experience |
| `dim_skill` | Skills catalog | skill_id, skill_name, category_id |
| `dim_skill_category` | Skill groupings | category_id, category_name |
| `dim_location` | Geographic data | location_id, country, city |
| `fact_user_skill` | User-skill relationships | user_id, skill_id, proficiency_level, years_of_experience |

### Operational Tables
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `profiles` | Auth-linked profiles | user_id, full_name, username |
| `employee_results` | CV processing results | user_id, structured_data, processing_status |

---

## Example Queries the AI Will Generate

| User Question | Generated SQL |
|---------------|---------------|
| "How many employees have Python skill?" | `SELECT COUNT(DISTINCT fus.user_id) FROM fact_user_skill fus JOIN dim_skill ds ON fus.skill_id = ds.skill_id WHERE LOWER(ds.skill_name) LIKE '%python%'` |
| "Show me skill distribution by category" | `SELECT dsc.category_name, COUNT(ds.skill_id) as skill_count FROM dim_skill_category dsc LEFT JOIN dim_skill ds ON dsc.category_id = ds.category_id GROUP BY dsc.category_name` |
| "List top 5 skills" | `SELECT ds.skill_name, COUNT(fus.user_id) as user_count FROM dim_skill ds LEFT JOIN fact_user_skill fus ON ds.skill_id = fus.skill_id GROUP BY ds.skill_name ORDER BY user_count DESC LIMIT 5` |

---

## Security Measures

1. **Read-Only Queries**: Only SELECT statements allowed; reject INSERT/UPDATE/DELETE
2. **Query Validation**: Parse and validate SQL before execution
3. **Role Check**: Only admin and hr_manager can use this feature
4. **Service Role**: Use service role for query execution (bypasses RLS for analytics)
5. **Error Sanitization**: Don't expose raw SQL errors to users

---

## Files to Create
1. `supabase/functions/analytics-chat/index.ts` - Edge function for AI + SQL execution
2. `src/components/admin/AnalyticsChat.tsx` - Chat UI component
3. `src/components/admin/QueryResultDisplay.tsx` - Dynamic result visualizer
4. `src/hooks/useAnalyticsChat.ts` - React hook for chat logic

## Files to Modify
1. `src/pages/AdminDashboard.tsx` - Add the analytics chat panel
2. `supabase/config.toml` - Register new edge function

---

## Technical Details

### Edge Function Flow
```text
1. Receive question + validate auth
2. Build prompt with schema context
3. Call Lovable AI Gateway (google/gemini-3-flash-preview)
4. Extract SQL from response
5. Validate SQL is SELECT-only
6. Execute query with service role
7. Format results + suggest chart type
8. Return to frontend
```

### AI Prompt Structure
The system prompt will include:
- Complete database schema with relationships
- Example queries for reference
- Output format instructions (JSON with sql, chartType, description)
- Safety rules (SELECT only, no modifications)

### Result Visualization Logic
```text
Result Type          -> Visualization
─────────────────────────────────────
Single number        -> Big metric card
List of names        -> Table
Category + count     -> Bar chart
Percentages          -> Pie chart
Time series          -> Line chart
```

---

## Example UI Flow

1. User clicks "Ask AI" button on dashboard
2. Chat panel slides open
3. User types: "How many employees know React?"
4. AI generates SQL query
5. Query executes against database
6. Result displays as: "**42 employees** have React skills"
7. Optional: Show as bar chart if comparing multiple skills
