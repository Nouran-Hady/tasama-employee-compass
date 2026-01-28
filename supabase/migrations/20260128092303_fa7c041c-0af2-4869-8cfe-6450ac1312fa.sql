CREATE OR REPLACE FUNCTION public.execute_readonly_query(query_text text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result jsonb;
  query_upper text;
BEGIN
  -- Normalize query for checking
  query_upper := upper(trim(query_text));
  
  -- Ensure query starts with SELECT or WITH (for CTEs)
  IF NOT (query_upper LIKE 'SELECT%' OR query_upper LIKE 'WITH%') THEN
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
$function$