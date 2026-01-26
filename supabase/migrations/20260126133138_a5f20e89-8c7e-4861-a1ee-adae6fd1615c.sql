-- Create table to store saved analytics queries and results
CREATE TABLE public.saved_analytics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  query_text TEXT NOT NULL,
  sql_query TEXT,
  chart_type TEXT,
  result_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.saved_analytics ENABLE ROW LEVEL SECURITY;

-- Policies for admin and hr_manager to manage saved analytics
CREATE POLICY "Admins and HR managers can view all saved analytics"
ON public.saved_analytics
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role IN ('admin', 'hr_manager')
  )
);

CREATE POLICY "Admins and HR managers can create saved analytics"
ON public.saved_analytics
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role IN ('admin', 'hr_manager')
  )
);

CREATE POLICY "Users can delete their own saved analytics"
ON public.saved_analytics
FOR DELETE
USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_saved_analytics_updated_at
BEFORE UPDATE ON public.saved_analytics
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();