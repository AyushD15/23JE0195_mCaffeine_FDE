-- Server-side read authorization for profiles, roles, and purchase orders.
-- User mutations are intentionally not granted in this milestone.

CREATE SCHEMA IF NOT EXISTS private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create function private.has_current_user_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles as assigned_role
    where assigned_role.user_id = (select auth.uid())
      and assigned_role.role = required_role
  );
$$;

revoke all on function private.has_current_user_role(public.app_role)
  from public, anon, authenticated;
grant execute on function private.has_current_user_role(public.app_role)
  to authenticated;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.user_roles enable row level security;
alter table public.user_roles force row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_orders force row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

drop policy if exists user_roles_select_own on public.user_roles;
create policy user_roles_select_own
  on public.user_roles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists purchase_orders_select_by_role on public.purchase_orders;
create policy purchase_orders_select_by_role
  on public.purchase_orders
  for select
  to authenticated
  using (
    (
      private.has_current_user_role('CREATOR'::public.app_role)
      and creator_id = (select auth.uid())
    )
    or (
      private.has_current_user_role('APPROVER'::public.app_role)
      and status = 'SUBMITTED'::public.po_status
    )
  );

-- Revoke inherited and direct table access, then grant only the reads guarded
-- by the policies above. In particular, do not grant any table access to anon.
revoke all privileges on table
  public.profiles,
  public.user_roles,
  public.purchase_orders
from public, anon, authenticated;

grant select on table
  public.profiles,
  public.user_roles,
  public.purchase_orders
to authenticated;
