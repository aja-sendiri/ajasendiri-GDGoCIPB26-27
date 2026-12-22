-- @up
alter table public.workspaces
  add column if not exists icon text not null default 'store';

alter table public.workspaces
  drop constraint if exists chk_workspaces_icon;

alter table public.workspaces
  add constraint chk_workspaces_icon check (
    icon in (
      'store',
      'coffee',
      'utensils',
      'shopping-bag',
      'warehouse',
      'building-2',
      'briefcase',
      'factory',
      'truck',
      'package',
      'sparkles',
      'layers'
    )
  );

drop policy if exists "workspaces_delete_own" on public.workspaces;
revoke delete on public.workspaces from authenticated;

-- @down
grant delete on public.workspaces to authenticated;

drop policy if exists "workspaces_delete_own" on public.workspaces;
create policy "workspaces_delete_own" on public.workspaces
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

alter table public.workspaces
  drop constraint if exists chk_workspaces_icon;

alter table public.workspaces
  drop column if exists icon;
