-- Grant execute permission on execute_readonly_query to authenticated users
GRANT EXECUTE ON FUNCTION public.execute_readonly_query(text) TO authenticated;

-- Create a wrapper function that checks user roles before executing
CREATE OR REPLACE FUNCTION public.execute_analytics_query(query_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  result jsonb;
  current_user_id uuid;
BEGIN
  -- Get current user ID
  current_user_id := auth.uid();
  
  -- Check if user has admin or hr_manager role
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = current_user_id 
    AND role IN ('admin', 'hr_manager')
  ) THEN
    RAISE EXCEPTION 'Access denied: requires admin or hr_manager role';
  END IF;
  
  -- Execute the readonly query
  RETURN public.execute_readonly_query(query_text);
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.execute_analytics_query(text) TO authenticated;