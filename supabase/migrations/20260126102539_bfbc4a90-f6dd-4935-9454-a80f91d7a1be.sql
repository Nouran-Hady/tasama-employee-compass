
-- =============================================================
-- 🌟 HR ANALYTICS STAR SCHEMA DATABASE
-- AI-Powered Skill Extraction & Analytics System
-- =============================================================

-- Create role enum for access control
CREATE TYPE public.app_role AS ENUM ('admin', 'hr_manager', 'employee');

-- =============================================================
-- 📋 USER ROLES TABLE (Security)
-- =============================================================
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL DEFAULT 'employee',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- =============================================================
-- 👤 DIMENSION: USER (dim_user)
-- =============================================================
CREATE TABLE public.dim_user (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT,
    job_title TEXT,
    years_of_experience INTEGER DEFAULT 0,
    profile_photo_url TEXT,
    linkedin_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_dim_user_auth_user_id ON public.dim_user(auth_user_id);
CREATE INDEX idx_dim_user_full_name ON public.dim_user(full_name);
CREATE INDEX idx_dim_user_job_title ON public.dim_user(job_title);

-- =============================================================
-- 🏷️ DIMENSION: SKILL CATEGORY (dim_skill_category)
-- =============================================================
CREATE TABLE public.dim_skill_category (
    category_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_name TEXT NOT NULL UNIQUE,
    description TEXT,
    icon TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_dim_skill_category_name ON public.dim_skill_category(category_name);

-- Seed default categories
INSERT INTO public.dim_skill_category (category_name, description) VALUES
    ('Programming Language', 'Software development languages'),
    ('LLM & AI', 'Large Language Models and AI technologies'),
    ('Finance', 'Financial analysis and accounting skills'),
    ('Business', 'Business management and strategy'),
    ('Soft Skills', 'Communication, leadership, and interpersonal skills'),
    ('Data & Analytics', 'Data science and analytics tools'),
    ('Cloud & DevOps', 'Cloud platforms and DevOps practices'),
    ('Design', 'UI/UX and graphic design skills');

-- =============================================================
-- 🎯 DIMENSION: SKILL (dim_skill)
-- =============================================================
CREATE TABLE public.dim_skill (
    skill_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    skill_name TEXT NOT NULL UNIQUE,
    category_id UUID REFERENCES public.dim_skill_category(category_id) ON DELETE SET NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_dim_skill_name ON public.dim_skill(skill_name);
CREATE INDEX idx_dim_skill_category_id ON public.dim_skill(category_id);

-- Seed example skills
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'Python', category_id, 'General-purpose programming language' FROM public.dim_skill_category WHERE category_name = 'Programming Language';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'JavaScript', category_id, 'Web development language' FROM public.dim_skill_category WHERE category_name = 'Programming Language';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'TypeScript', category_id, 'Typed JavaScript superset' FROM public.dim_skill_category WHERE category_name = 'Programming Language';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'OpenAI GPT', category_id, 'OpenAI large language models' FROM public.dim_skill_category WHERE category_name = 'LLM & AI';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'Ollama', category_id, 'Local LLM deployment' FROM public.dim_skill_category WHERE category_name = 'LLM & AI';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'Excel', category_id, 'Spreadsheet and data analysis' FROM public.dim_skill_category WHERE category_name = 'Finance';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'Odoo', category_id, 'ERP and business management' FROM public.dim_skill_category WHERE category_name = 'Business';
INSERT INTO public.dim_skill (skill_name, category_id, description)
SELECT 'Leadership', category_id, 'Team leadership and management' FROM public.dim_skill_category WHERE category_name = 'Soft Skills';

-- =============================================================
-- 📍 DIMENSION: LOCATION (dim_location)
-- =============================================================
CREATE TABLE public.dim_location (
    location_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    country TEXT NOT NULL,
    city TEXT,
    area TEXT,
    timezone TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_dim_location_country ON public.dim_location(country);
CREATE INDEX idx_dim_location_city ON public.dim_location(city);
CREATE INDEX idx_dim_location_area ON public.dim_location(area);

-- Seed example locations
INSERT INTO public.dim_location (country, city, area) VALUES
    ('Egypt', 'Cairo', 'New Cairo'),
    ('Egypt', 'Cairo', 'Maadi'),
    ('Egypt', 'Alexandria', 'Smouha'),
    ('UAE', 'Dubai', 'Business Bay'),
    ('Saudi Arabia', 'Riyadh', 'Olaya');

-- =============================================================
-- ⭐ FACT TABLE: USER SKILL (fact_user_skill)
-- =============================================================
CREATE TABLE public.fact_user_skill (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.dim_user(user_id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES public.dim_skill(skill_id) ON DELETE CASCADE,
    location_id UUID REFERENCES public.dim_location(location_id) ON DELETE SET NULL,
    proficiency_level INTEGER DEFAULT 1 CHECK (proficiency_level BETWEEN 1 AND 5),
    years_of_experience NUMERIC(4,1) DEFAULT 0,
    is_primary_skill BOOLEAN DEFAULT false,
    extracted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    source TEXT DEFAULT 'cv', -- 'cv', 'linkedin', 'manual'
    UNIQUE (user_id, skill_id)
);

CREATE INDEX idx_fact_user_skill_user_id ON public.fact_user_skill(user_id);
CREATE INDEX idx_fact_user_skill_skill_id ON public.fact_user_skill(skill_id);
CREATE INDEX idx_fact_user_skill_location_id ON public.fact_user_skill(location_id);
CREATE INDEX idx_fact_user_skill_proficiency ON public.fact_user_skill(proficiency_level);

-- =============================================================
-- 📊 PROFILES TABLE (for auth integration)
-- =============================================================
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    username TEXT,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_user_id ON public.profiles(user_id);

-- =============================================================
-- 📄 EMPLOYEE RESULTS TABLE (CV processing results)
-- =============================================================
CREATE TABLE public.employee_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    structured_data JSONB,
    processing_status TEXT DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_employee_results_user_id ON public.employee_results(user_id);
CREATE INDEX idx_employee_results_status ON public.employee_results(processing_status);

-- =============================================================
-- 🔒 ROW LEVEL SECURITY POLICIES
-- =============================================================

-- Enable RLS on all tables
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_user ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_skill_category ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_skill ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dim_location ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fact_user_skill ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_results ENABLE ROW LEVEL SECURITY;

-- User Roles Policies
CREATE POLICY "Users can view own roles" ON public.user_roles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles" ON public.user_roles
    FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Profiles Policies
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles" ON public.profiles
    FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr_manager'));

-- Employee Results Policies
CREATE POLICY "Users can view own results" ON public.employee_results
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own results" ON public.employee_results
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own results" ON public.employee_results
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "HR can view all results" ON public.employee_results
    FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr_manager'));

-- Dim User Policies
CREATE POLICY "Users can view own dim_user" ON public.dim_user
    FOR SELECT USING (auth.uid() = auth_user_id);

CREATE POLICY "Users can insert own dim_user" ON public.dim_user
    FOR INSERT WITH CHECK (auth.uid() = auth_user_id);

CREATE POLICY "Users can update own dim_user" ON public.dim_user
    FOR UPDATE USING (auth.uid() = auth_user_id);

CREATE POLICY "HR can view all dim_users" ON public.dim_user
    FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr_manager'));

-- Skill Category Policies (public read)
CREATE POLICY "Anyone can view skill categories" ON public.dim_skill_category
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage skill categories" ON public.dim_skill_category
    FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Skill Policies (public read)
CREATE POLICY "Anyone can view skills" ON public.dim_skill
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage skills" ON public.dim_skill
    FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Location Policies (public read)
CREATE POLICY "Anyone can view locations" ON public.dim_location
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage locations" ON public.dim_location
    FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Fact User Skill Policies
CREATE POLICY "Users can view own skills" ON public.fact_user_skill
    FOR SELECT USING (
        user_id IN (SELECT user_id FROM public.dim_user WHERE auth_user_id = auth.uid())
    );

CREATE POLICY "Users can insert own skills" ON public.fact_user_skill
    FOR INSERT WITH CHECK (
        user_id IN (SELECT user_id FROM public.dim_user WHERE auth_user_id = auth.uid())
    );

CREATE POLICY "Users can update own skills" ON public.fact_user_skill
    FOR UPDATE USING (
        user_id IN (SELECT user_id FROM public.dim_user WHERE auth_user_id = auth.uid())
    );

CREATE POLICY "HR can view all user skills" ON public.fact_user_skill
    FOR SELECT USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr_manager'));

-- =============================================================
-- 🔄 TRIGGERS
-- =============================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_dim_user_updated_at
    BEFORE UPDATE ON public.dim_user
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_employee_results_updated_at
    BEFORE UPDATE ON public.employee_results
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (user_id, full_name, avatar_url)
    VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url');
    
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'employee');
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
