-- Each employee's files live under a folder named after their auth user id: <user_id>/<source>/<file>
CREATE POLICY "Employees can view own documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'employee-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Employees can upload own documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'employee-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Employees can update own documents"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'employee-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Employees can delete own documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'employee-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "HR can view all employee documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'employee-documents' AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'hr_manager'::app_role)));

-- Track where each source file was stored
ALTER TABLE public.employee_sources ADD COLUMN IF NOT EXISTS storage_path text;