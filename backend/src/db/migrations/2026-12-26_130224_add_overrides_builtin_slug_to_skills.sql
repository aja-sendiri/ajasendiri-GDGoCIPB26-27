-- @up
alter table public.skills
  add column if not exists overrides_builtin_slug text null check (
    overrides_builtin_slug is null
    or (
      overrides_builtin_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
      and char_length(overrides_builtin_slug) between 2 and 40
    )
  );

create unique index if not exists uq_skills_workspace_override_slug
  on public.skills (workspace_id, overrides_builtin_slug)
  where is_builtin = false and overrides_builtin_slug is not null;

alter table public.skills
  drop constraint if exists chk_skills_builtin_override;
alter table public.skills
  add constraint chk_skills_builtin_override check (
    is_builtin = false or overrides_builtin_slug is null
  );

-- @down
alter table public.skills
  drop constraint if exists chk_skills_builtin_override;
drop index if exists public.uq_skills_workspace_override_slug;
alter table public.skills
  drop column if exists overrides_builtin_slug;
