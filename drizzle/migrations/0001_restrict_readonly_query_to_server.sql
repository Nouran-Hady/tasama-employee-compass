REVOKE EXECUTE ON FUNCTION public.execute_readonly_query(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_readonly_query(text) TO service_role;
COMMENT ON FUNCTION public.execute_readonly_query(text) IS 'Internal analytics executor. Direct access is restricted to service_role; signed-in analytics uses the role-checked execute_analytics_query wrapper.';

DO $test$
BEGIN
  IF has_function_privilege('anon', 'public.execute_readonly_query(text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.execute_readonly_query(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client roles must not execute the internal analytics executor';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.execute_readonly_query(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Server analytics must retain executor access';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.execute_analytics_query(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Role-checked saved analytics must retain access';
  END IF;
END;
$test$;