
# Fix Analytics Chat to Show Visualizations

## Problem Identified

The Analytics Assistant is returning **empty data** (`data: []`) because the SCHEMA_CONTEXT sent to the LLM has the **wrong JSONB structure**. 

**Current (incorrect) schema in prompt:**
```
'Skills' (array of objects) -> Each has 'Name' and optional 'Proficiency'
```

**Actual data structure:**
```
'Skills & Tools' -> 
  - 'Technical skills' (array) -> Each has 'Skill' and 'Proficiency (1-5)'  
  - 'Business/Soft skills' (simple string array)
  - 'Tools used' (simple string array)
```

The LLM generates SQL like:
```sql
structured_data->'Skills' 
```

But the data actually uses:
```sql
structured_data->'Skills & Tools'->'Technical skills'
```

---

## Solution

Update the `SCHEMA_CONTEXT` in the edge function to match the **actual JSONB structure** of `employee_results.structured_data`.

### Changes to `supabase/functions/analytics-chat/index.ts`

**1. Fix the schema documentation to reflect real data structure:**

Replace the Skills section with:

```
- structured_data (jsonb) - Contains ALL extracted CV data including:
  - 'Identity & Contact' -> 'Full legal name', 'Work Email', 'Phone', etc.
  - 'Role & Employment' -> 'Current job title', 'Current employer'
  - 'Career History' (array) -> Each entry has 'Company', 'Title', 'Start date', 'End date', 'Responsibilities'
  - 'Skills & Tools' -> Contains:
    - 'Technical skills' (array of objects) -> Each has 'Skill' (name) and 'Proficiency (1-5)'
    - 'Business/Soft skills' (array of strings)
    - 'Tools used' (array of strings)
  - 'Education & Credentials' -> 'Degree', 'Field', 'University', 'Certifications'
  - 'Personal' -> 'Nationality', 'Date of birth', 'Languages'
```

**2. Update the SQL example queries:**

Replace the example queries with:

```sql
-- Extract all technical skills:
SELECT skill->>'Skill' as skill_name 
FROM employee_results, 
     jsonb_array_elements(structured_data->'Skills & Tools'->'Technical skills') as skill

-- Count employees per technical skill:
SELECT skill->>'Skill' as skill_name, COUNT(DISTINCT user_id) as employee_count
FROM employee_results, 
     jsonb_array_elements(structured_data->'Skills & Tools'->'Technical skills') as skill
GROUP BY skill->>'Skill'
ORDER BY employee_count DESC

-- Extract soft skills (simple string array):
SELECT soft_skill as skill_name
FROM employee_results, 
     jsonb_array_elements_text(structured_data->'Skills & Tools'->'Business/Soft skills') as soft_skill

-- Get tools used:
SELECT tool as tool_name
FROM employee_results, 
     jsonb_array_elements_text(structured_data->'Skills & Tools'->'Tools used') as tool
```

**3. Deploy the updated edge function**

---

## Technical Details

| File | Change |
|------|--------|
| `supabase/functions/analytics-chat/index.ts` | Update `SCHEMA_CONTEXT` with correct JSONB paths and example SQL |

After this fix:
- The LLM will generate correct SQL queries that match the actual data
- Queries will return real data (not empty arrays)
- The `QueryResultDisplay` component will render bar charts, pie charts, and tables
- Users will see visualizations instead of "No data found" messages
