-- Fix missing user role for existing user
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'employee'::user_role
FROM auth.users 
WHERE email = 'n.hady@nu.edu.eg'
  AND id NOT IN (SELECT user_id FROM public.user_roles WHERE user_id IS NOT NULL);