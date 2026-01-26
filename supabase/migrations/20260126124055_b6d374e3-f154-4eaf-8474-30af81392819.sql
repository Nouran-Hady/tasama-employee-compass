-- Create a function to execute read-only queries for analytics
-- This function is restricted to SELECT statements only

CREATE OR REPLACE FUNCTION public.execute_readonly_query(query_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
  query_upper text;
BEGIN
  -- Normalize query for checking
  query_upper := upper(trim(query_text));
  
  -- Ensure query starts with SELECT
  IF NOT (query_upper LIKE 'SELECT%') THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  
  -- Check for dangerous keywords
  IF query_upper ~ '\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|EXECUTE|COPY)\b' THEN
    RAISE EXCEPTION 'Query contains forbidden keywords';
  END IF;
  
  -- Execute the query and return results as JSON
  EXECUTE 'SELECT jsonb_agg(row_to_json(t)) FROM (' || query_text || ') t'
  INTO result;
  
  -- Return empty array if no results
  RETURN COALESCE(result, '[]'::jsonb);
END;
$$;

-- Only allow service role to execute this function (called from edge functions)
REVOKE ALL ON FUNCTION public.execute_readonly_query(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.execute_readonly_query(text) FROM anon;
REVOKE ALL ON FUNCTION public.execute_readonly_query(text) FROM authenticated;
-- Note: service_role has access by default through SECURITY DEFINER