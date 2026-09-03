CREATE OR REPLACE FUNCTION public.search_employees(term text, max_results integer DEFAULT 5)
RETURNS TABLE (
  result_id uuid,
  user_id uuid,
  display_name text,
  job_title text,
  employer text,
  score real
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  q text := lower(trim(coalesce(term, '')));
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'hr_manager')
          OR current_setting('request.jwt.claim.role', true) = 'service_role'
          OR auth.uid() IS NULL) THEN
    RAISE EXCEPTION 'Access denied: requires admin or hr_manager role';
  END IF;

  IF length(q) < 2 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH names AS (
    SELECT er.id AS n_rid, er.user_id AS n_uid,
      NULLIF(er.structured_data->'Identity & Contact'->>'Preferred name', 'Not Provided') AS n_preferred,
      NULLIF(er.structured_data->'Identity & Contact'->>'Full legal name', 'Not Provided') AS n_legal,
      NULLIF(er.structured_data->'Identity & Contact'->>'cv_name', 'Not Provided') AS n_cv,
      NULLIF(er.structured_data->'Identity & Contact'->>'linkedin_username', 'Not Provided') AS n_li,
      NULLIF(er.structured_data->'Identity & Contact'->>'username', 'Not Provided') AS n_uname,
      p.full_name AS n_pf, p.username AS n_pu,
      NULLIF(er.structured_data->'Role & Employment'->>'Current job title', 'Not Provided') AS n_title,
      COALESCE(NULLIF(er.structured_data->'Role & Employment'->>'Current company', 'Not Provided'),
               NULLIF(er.structured_data->'Role & Employment'->>'Current employer', 'Not Provided')) AS n_employer
    FROM public.employee_results er
    LEFT JOIN public.profiles p ON p.user_id = er.user_id
  ),
  scored AS (
    SELECT n_rid, n_uid,
      COALESCE(n_preferred, n_cv, n_pf, n_legal, n_pu, n_uname, 'Unknown') AS s_name,
      n_title, n_employer,
      GREATEST(
        similarity(lower(coalesce(n_preferred,'')), q),
        similarity(lower(coalesce(n_legal,'')), q),
        similarity(lower(coalesce(n_cv,'')), q),
        similarity(lower(replace(coalesce(n_li,''),'-',' ')), q),
        similarity(lower(coalesce(n_uname,'')), q),
        similarity(lower(coalesce(n_pf,'')), q),
        similarity(lower(coalesce(n_pu,'')), q),
        CASE WHEN lower(coalesce(n_preferred,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(n_legal,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(n_cv,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(n_pf,'')) ILIKE '%' || q || '%'
             THEN 0.9::real ELSE 0::real END
      ) AS s_score
    FROM names
  )
  SELECT s.n_rid, s.n_uid, s.s_name, s.n_title, s.n_employer, s.s_score
  FROM scored s
  WHERE s.s_score >= 0.25
  ORDER BY s.s_score DESC
  LIMIT max_results;
END;
$$;