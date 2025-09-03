-- Add unique constraint on user_id for employee_results table to support upsert operations
ALTER TABLE public.employee_results ADD CONSTRAINT employee_results_user_id_unique UNIQUE (user_id);

-- Ensure RLS policies are working correctly for employee data insertion
-- The existing policies should already be sufficient, but let's verify they work as expected