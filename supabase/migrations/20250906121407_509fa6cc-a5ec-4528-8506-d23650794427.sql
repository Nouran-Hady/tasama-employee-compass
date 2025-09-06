-- Add LinkedIn-specific columns to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS linkedin_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS linkedin_headline TEXT,
ADD COLUMN IF NOT EXISTS linkedin_profile_picture TEXT,
ADD COLUMN IF NOT EXISTS linkedin_profile_url TEXT;

-- Create index on linkedin_id for better performance
CREATE INDEX IF NOT EXISTS idx_profiles_linkedin_id ON public.profiles(linkedin_id);

-- Update the data_sources column to include LinkedIn option
-- (This column already exists but ensuring it can handle LinkedIn data)