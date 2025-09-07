-- Add username and separate name fields to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS linkedin_username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS national_id_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cv_name TEXT;

-- Create index on username for faster lookups
CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles(username);