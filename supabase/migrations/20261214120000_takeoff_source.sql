alter table public.project_takeoffs
  add column if not exists source text,
  add column if not exists source_ref text;

alter table public.project_takeoffs
  drop constraint if exists project_takeoffs_source_check,
  add constraint project_takeoffs_source_check
    check (source is null or source in ('dosificacion', 'materiales', 'receta'));
