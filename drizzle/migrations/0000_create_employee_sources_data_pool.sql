-- Data pool: one row per user per raw source (cv, id_front, id_back, linkedin)
CREATE TABLE public.employee_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('cv', 'id_front', 'id_back', 'linkedin')),
  file_name text,
  raw_text text,
  raw_json jsonb,
  parsed_json jsonb,
  captured_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_sources TO authenticated;
GRANT ALL ON public.employee_sources TO service_role;

ALTER TABLE public.employee_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sources" ON public.employee_sources
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own sources" ON public.employee_sources
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own sources" ON public.employee_sources
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own sources" ON public.employee_sources
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "HR can view all sources" ON public.employee_sources
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'hr_manager'::app_role));

CREATE TRIGGER update_employee_sources_updated_at
  BEFORE UPDATE ON public.employee_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Provenance for resolved profile fields: { "<field path>": { "source": "cv", "alternatives": [{"source":"linkedin","value":"..."}] } }
ALTER TABLE public.employee_results ADD COLUMN IF NOT EXISTS field_sources jsonb;