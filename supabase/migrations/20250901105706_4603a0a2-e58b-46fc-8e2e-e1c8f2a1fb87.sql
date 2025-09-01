-- Add LinkedIn-specific fields to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS linkedin_connected BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS linkedin_profile_data JSONB,
ADD COLUMN IF NOT EXISTS data_sources TEXT[] DEFAULT ARRAY['CV'];

-- Add data source tracking to skills table
ALTER TABLE public.skills 
ADD COLUMN IF NOT EXISTS data_source TEXT DEFAULT 'CV';

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_profiles_linkedin_connected ON public.profiles(linkedin_connected);
CREATE INDEX IF NOT EXISTS idx_profiles_data_sources ON public.profiles USING GIN(data_sources);
CREATE INDEX IF NOT EXISTS idx_skills_data_source ON public.skills(data_source);