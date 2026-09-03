CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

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
    SELECT er.id AS rid, er.user_id AS uid,
      NULLIF(er.structured_data->'Identity & Contact'->>'Preferred name', 'Not Provided') AS preferred,
      NULLIF(er.structured_data->'Identity & Contact'->>'Full legal name', 'Not Provided') AS legal,
      NULLIF(er.structured_data->'Identity & Contact'->>'cv_name', 'Not Provided') AS cv_name,
      NULLIF(er.structured_data->'Identity & Contact'->>'linkedin_username', 'Not Provided') AS li,
      NULLIF(er.structured_data->'Identity & Contact'->>'username', 'Not Provided') AS uname,
      p.full_name AS pf, p.username AS pu,
      NULLIF(er.structured_data->'Role & Employment'->>'Current job title', 'Not Provided') AS title,
      COALESCE(NULLIF(er.structured_data->'Role & Employment'->>'Current company', 'Not Provided'),
               NULLIF(er.structured_data->'Role & Employment'->>'Current employer', 'Not Provided')) AS employer
    FROM public.employee_results er
    LEFT JOIN public.profiles p ON p.user_id = er.user_id
  ),
  scored AS (
    SELECT rid, uid,
      COALESCE(preferred, cv_name, pf, legal, pu, uname, 'Unknown') AS dname,
      title, employer,
      GREATEST(
        similarity(lower(coalesce(preferred,'')), q),
        similarity(lower(coalesce(legal,'')), q),
        similarity(lower(coalesce(cv_name,'')), q),
        similarity(lower(replace(coalesce(li,''),'-',' ')), q),
        similarity(lower(coalesce(uname,'')), q),
        similarity(lower(coalesce(pf,'')), q),
        similarity(lower(coalesce(pu,'')), q),
        CASE WHEN lower(coalesce(preferred,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(legal,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(cv_name,'')) ILIKE '%' || q || '%'
               OR lower(coalesce(pf,'')) ILIKE '%' || q || '%'
             THEN 0.9::real ELSE 0::real END
      ) AS s
    FROM names
  )
  SELECT rid, uid, dname, title, employer, s
  FROM scored
  WHERE s >= 0.25
  ORDER BY s DESC
  LIMIT max_results;
END;
$$;

REVOKE ALL ON FUNCTION public.search_employees(text, integer) FROM public;
GRANT EXECUTE ON FUNCTION public.search_employees(text, integer) TO authenticated, service_role;