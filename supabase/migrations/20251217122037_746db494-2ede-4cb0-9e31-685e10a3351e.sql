-- Add explicit admin-only DELETE policy on user_roles table
-- This ensures only admins can remove role assignments

CREATE POLICY "Only admins can delete roles"
ON public.user_roles
FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));