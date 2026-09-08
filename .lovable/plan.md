# Show sign-up emails in the admin Employee Profiles list

## Diagnosis (verified)

- The database already stores each employee's sign-up email in their profile (all 12 employees have one).
- The admin page code already prefers that sign-up email (`profiles.email`) over any CV email — this change was saved last turn.
- The live preview is still running the **old version** of that file: the dev server serves a stale copy that only reads the CV email, so every row shows "No email".

## Plan

1. Restart the dev server so the preview picks up the saved code (no code or data changes needed).
2. Verify on the live `/admin` page that each employee row shows their sign-up email (e.g. `mostafa_noaman@rayacorp.com`, `doaahdf2022@gmail.com`) instead of "No email".
3. If a row still shows "No email" after the restart, add a fallback that also checks the CV's `Personal email`/`Work email` fields — but verification so far indicates this won't be needed.

## Technical details

- File involved: `src/hooks/useAdminAnalytics.ts` (already contains `email: p.email || emailFromCV`).
- Rendering: `src/components/admin/EmployeeTable.tsx` already displays `employee.email` — no change needed.
- No database migration required; `profiles.email` is populated by the existing sign-up trigger.
