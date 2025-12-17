-- Drop the dangerous INSERT policy that allows users to self-assign roles
-- This prevents privilege escalation where users could assign themselves 'admin' role
DROP POLICY IF EXISTS "Users can insert their own roles" ON public.user_roles;

-- Create a SECURITY DEFINER function for admins to assign roles to other users
CREATE OR REPLACE FUNCTION public.admin_assign_role(_target_user_id uuid, _role user_role)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only admins can assign roles
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Unauthorized: Only admins can assign roles';
  END IF;
  
  -- Insert the role (or do nothing if already exists due to unique constraint)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (_target_user_id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;
  
  RETURN true;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.admin_assign_role(uuid, user_role) TO authenticated;