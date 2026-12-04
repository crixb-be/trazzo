alter table public.project_records
  drop constraint project_records_kind_check,
  add constraint project_records_kind_check
    check (kind in ('note', 'photo', 'budget', 'checklist'));
