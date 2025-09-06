-- Remove LinkedIn-related columns from profiles table
ALTER TABLE public.profiles 
DROP COLUMN IF EXISTS linkedin_connected,
DROP COLUMN IF EXISTS linkedin_profile_data, 
DROP COLUMN IF EXISTS linkedin_url;