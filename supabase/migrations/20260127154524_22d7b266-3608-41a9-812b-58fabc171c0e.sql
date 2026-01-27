-- Add delete policy for employee_results (admin and hr_manager can delete)
CREATE POLICY "HR can delete employee results"
ON public.employee_results
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'hr_manager'::app_role));

-- Users can also delete their own results
CREATE POLICY "Users can delete own results"
ON public.employee_results
FOR DELETE
USING (auth.uid() = user_id);