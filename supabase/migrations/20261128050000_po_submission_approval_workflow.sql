-- Milestone 5: atomic PO submission, review and append-only status history.
-- The 4C complete-header check blocked incomplete, correctable drafts. Remove
-- only that check; retain exact line arithmetic and enforce document tolerance
-- at submission while keeping document-total mismatches saveable as drafts.
alter table public.purchase_orders drop constraint if exists purchase_orders_complete_header_check;

create table public.purchase_order_status_history (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  previous_status public.po_status not null,
  new_status public.po_status not null,
  actor_id uuid not null references auth.users(id),
  created_at timestamptz not null default pg_catalog.now(),
  comment text,
  constraint purchase_order_history_transition_check check (
    (previous_status in ('DRAFT'::public.po_status,'REJECTED'::public.po_status) and new_status = 'SUBMITTED'::public.po_status)
    or (previous_status = 'SUBMITTED'::public.po_status and new_status in ('APPROVED'::public.po_status,'REJECTED'::public.po_status))
  ),
  constraint purchase_order_history_rejection_comment_check check (
    new_status <> 'REJECTED'::public.po_status or pg_catalog.btrim(coalesce(comment,'')) <> ''
  )
);
create index purchase_order_status_history_po_created_idx on public.purchase_order_status_history(purchase_order_id, created_at);
alter table public.purchase_order_status_history enable row level security;
alter table public.purchase_order_status_history force row level security;
revoke all on public.purchase_order_status_history from public, anon, authenticated;
grant select on public.purchase_order_status_history to authenticated;
create policy purchase_order_status_history_select_visible on public.purchase_order_status_history
  for select to authenticated using (
    exists (select 1 from public.purchase_orders po where po.id = public.purchase_order_status_history.purchase_order_id)
  );

-- Serialize every direct API line-item mutation against submission's parent lock.
-- Once the submitter locks the PO, concurrent item writes wait and then observe
-- the committed SUBMITTED status, which fails the existing RLS/this trigger.
create or replace function private.guard_purchase_order_item_write()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare parent_id uuid;
  parent_owner uuid;
  parent_status public.po_status;
begin
  if (select auth.uid()) is null or not private.has_current_user_role('CREATOR'::public.app_role) then
    raise exception using errcode='42501', message='Creator access required';
  end if;
  if tg_op = 'UPDATE' and new.purchase_order_id is distinct from old.purchase_order_id then
    raise exception using errcode='42501', message='Line item parent cannot be changed';
  end if;
  parent_id := case when tg_op = 'DELETE' then old.purchase_order_id else new.purchase_order_id end;
  select po.creator_id, po.status into parent_owner, parent_status
    from public.purchase_orders po where po.id=parent_id for update;
  if not found or parent_owner <> (select auth.uid()) or parent_status not in ('DRAFT'::public.po_status,'REJECTED'::public.po_status) then
    raise exception using errcode='42501', message='Editable PO required';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists purchase_order_items_guard_workflow_write on public.purchase_order_items;
create trigger purchase_order_items_guard_workflow_write before insert or update or delete on public.purchase_order_items
  for each row execute function private.guard_purchase_order_item_write();
revoke all on function private.guard_purchase_order_item_write() from public, anon, authenticated;

create or replace function private.validate_po_for_submission(p_po_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders%rowtype;
  item_count bigint;
  arithmetic_ok boolean;
  lines_total numeric;
begin
  select * into po from public.purchase_orders where id=p_po_id for update;
  if not found then raise exception using errcode='P0002', message='PO not found'; end if;
  if po.po_number is null or pg_catalog.btrim(po.po_number)='' or po.po_date is null
     or not pg_catalog.isfinite(po.po_date) or po.vendor_name is null or pg_catalog.btrim(po.vendor_name)=''
     or po.document_total is null or po.document_total < 0 or po.extraction_method is null
     or pg_catalog.btrim(po.extraction_method)='' then
    raise exception using errcode='23514', message='PO header is incomplete';
  end if;
  select count(*), coalesce(bool_and(line.line_total = pg_catalog.round(line.quantity * line.unit_price, 2)), true),
         coalesce(sum(line.line_total),0)
    into item_count, arithmetic_ok, lines_total
    from public.purchase_order_items line where line.purchase_order_id=p_po_id;
  if item_count=0 then raise exception using errcode='23514', message='At least one line item is required'; end if;
  if not arithmetic_ok then raise exception using errcode='23514', message='Line item arithmetic is invalid'; end if;
  if pg_catalog.abs(po.document_total - lines_total) > 1.00::numeric then
    raise exception using errcode='23514', message='Document total is outside allowed tolerance';
  end if;
end $$;
revoke all on function private.validate_po_for_submission(uuid) from public, anon, authenticated;

-- A transition trigger also protects direct Data API status updates. There are
-- deliberately no normal-user status column grants; RPCs own the transitions.
create or replace function private.enforce_po_status_transition()
returns trigger language plpgsql security definer set search_path = '' as $$
declare event_comment text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.status in ('DRAFT'::public.po_status,'REJECTED'::public.po_status)
     and new.status='SUBMITTED'::public.po_status then
    if (select auth.uid()) is null or old.creator_id<>(select auth.uid())
       or not private.has_current_user_role('CREATOR'::public.app_role) then
      raise exception using errcode='42501', message='Creator access required';
    end if;
    perform private.validate_po_for_submission(new.id);
  elsif old.status='SUBMITTED'::public.po_status and new.status in ('APPROVED'::public.po_status,'REJECTED'::public.po_status) then
    if (select auth.uid()) is null or not private.has_current_user_role('APPROVER'::public.app_role) then
      raise exception using errcode='42501', message='Approver role required';
    end if;
    if old.creator_id=(select auth.uid()) then raise exception using errcode='42501', message='Self review is not permitted'; end if;
    event_comment := nullif(pg_catalog.btrim(pg_catalog.current_setting('app.po_workflow_comment', true)), '');
    if new.status='REJECTED'::public.po_status and event_comment is null then
      raise exception using errcode='22023', message='A rejection reason is required';
    end if;
  else
    raise exception using errcode='23514', message='Invalid PO status transition';
  end if;
  insert into public.purchase_order_status_history(purchase_order_id,previous_status,new_status,actor_id,comment)
    values(new.id,old.status,new.status,(select auth.uid()),event_comment);
  return new;
end $$;
revoke all on function private.enforce_po_status_transition() from public, anon, authenticated;
-- FORCE ROW LEVEL SECURITY also subjects the table owner to policies. The
-- SECURITY DEFINER audit trigger therefore must be owned by a BYPASSRLS role.
-- Fail during migration rather than install a transition that cannot write its
-- audit row if a project is migrated by a non-bypass role.
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    join pg_catalog.pg_roles r on r.oid=p.proowner
    where n.nspname='private'
      and p.proname='enforce_po_status_transition'
      and r.rolname=current_user
      and (r.rolsuper or r.rolbypassrls)
  ) then
    raise exception 'Workflow transition trigger owner must have BYPASSRLS for the forced-RLS audit table.';
  end if;
end $$;
drop trigger if exists purchase_orders_enforce_status_transition on public.purchase_orders;
create trigger purchase_orders_enforce_status_transition before update of status on public.purchase_orders
  for each row execute function private.enforce_po_status_transition();

create or replace function public.submit_purchase_order(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders%rowtype;
  history_row public.purchase_order_status_history%rowtype;
  old_status public.po_status;
begin
  if (select auth.uid()) is null then raise exception using errcode='42501',message='Authentication required'; end if;
  if not private.has_current_user_role('CREATOR'::public.app_role) then raise exception using errcode='42501',message='Creator role required'; end if;
  select * into po from public.purchase_orders where id=p_id for update;
  if not found or po.creator_id<>(select auth.uid()) then return pg_catalog.jsonb_build_object('outcome','not_found'); end if;
  if po.status not in ('DRAFT'::public.po_status,'REJECTED'::public.po_status) then return pg_catalog.jsonb_build_object('outcome','locked'); end if;
  old_status:=po.status;
  perform private.validate_po_for_submission(p_id);
  update public.purchase_orders set status='SUBMITTED'::public.po_status where id=p_id returning * into po;
  select * into history_row from public.purchase_order_status_history
    where purchase_order_id=p_id and previous_status=old_status and new_status='SUBMITTED'::public.po_status
      and actor_id=(select auth.uid()) order by created_at desc limit 1;
  return pg_catalog.jsonb_build_object('outcome','submitted','purchaseOrder',pg_catalog.to_jsonb(po),'history',pg_catalog.to_jsonb(history_row));
end $$;

create or replace function public.review_purchase_order(p_id uuid,p_action text,p_comment text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare po public.purchase_orders%rowtype;
  old_status public.po_status;
  next_status public.po_status;
  history_row public.purchase_order_status_history%rowtype;
begin
  if (select auth.uid()) is null then raise exception using errcode='42501',message='Authentication required'; end if;
  if not private.has_current_user_role('APPROVER'::public.app_role) then raise exception using errcode='42501',message='Approver role required'; end if;
  if p_action is null or p_action not in ('APPROVE','REJECT') then raise exception using errcode='22023',message='Invalid review action'; end if;
  if p_action='REJECT' and pg_catalog.btrim(coalesce(p_comment,''))='' then raise exception using errcode='22023',message='A rejection reason is required'; end if;
  select * into po from public.purchase_orders where id=p_id for update;
  if not found then return pg_catalog.jsonb_build_object('outcome','not_found'); end if;
  if po.creator_id=(select auth.uid()) then raise exception using errcode='42501',message='Self review is not permitted'; end if;
  if po.status<>'SUBMITTED'::public.po_status then return pg_catalog.jsonb_build_object('outcome','not_found'); end if;
  old_status:=po.status;
  next_status:=case when p_action='APPROVE' then 'APPROVED'::public.po_status else 'REJECTED'::public.po_status end;
  perform pg_catalog.set_config('app.po_workflow_comment',coalesce(p_comment,''),true);
  update public.purchase_orders set status=next_status where id=p_id returning * into po;
  select * into history_row from public.purchase_order_status_history
    where purchase_order_id=p_id and previous_status=old_status and new_status=next_status
      and actor_id=(select auth.uid()) order by created_at desc limit 1;
  return pg_catalog.jsonb_build_object('outcome','reviewed','decision',p_action,'purchaseOrder',pg_catalog.to_jsonb(po),'history',pg_catalog.to_jsonb(history_row));
end $$;
revoke all on function public.submit_purchase_order(uuid) from public, anon, authenticated;
revoke all on function public.review_purchase_order(uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_purchase_order(uuid) to authenticated;
grant execute on function public.review_purchase_order(uuid,text,text) to authenticated;

-- Draft persistence accepts nullable header details and document-total mismatch.
-- Exact individual line arithmetic remains enforced by the existing DB constraint.
-- This SECURITY INVOKER function continues to obey existing grants and RLS.
create or replace function public.save_purchase_order_draft(
  p_id uuid, p_expected_updated_at timestamptz, p_po_number text, p_po_date date,
  p_vendor_name text, p_document_total numeric, p_items jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare po public.purchase_orders%rowtype;
  line jsonb;
  n integer:=0;
  result_items jsonb;
begin
  if (select auth.uid()) is null or not private.has_current_user_role('CREATOR'::public.app_role) then
    raise exception using errcode='42501',message='Creator access required';
  end if;
  if p_po_number is null or pg_catalog.btrim(p_po_number)='' or pg_catalog.jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode='22023',message='Invalid draft';
  end if;
  if p_document_total is not null and (p_document_total<0 or pg_catalog.scale(p_document_total)>2 or p_document_total>999999999999.99::numeric) then
    raise exception using errcode='22003',message='Invalid document total';
  end if;
  if p_id is null then
    insert into public.purchase_orders(po_number,po_date,vendor_name,document_total,extraction_method)
      values(p_po_number,p_po_date,nullif(pg_catalog.btrim(coalesce(p_vendor_name,'')),''),p_document_total,'manual_entry') returning * into po;
  else
    select * into po from public.purchase_orders where id=p_id for update;
    if not found or po.creator_id<>(select auth.uid()) then return pg_catalog.jsonb_build_object('outcome','not_found'); end if;
    if po.status not in ('DRAFT'::public.po_status,'REJECTED'::public.po_status) then return pg_catalog.jsonb_build_object('outcome','locked'); end if;
    if po.updated_at is distinct from p_expected_updated_at then return pg_catalog.jsonb_build_object('outcome','conflict'); end if;
    update public.purchase_orders set po_number=p_po_number,po_date=p_po_date,
      vendor_name=nullif(pg_catalog.btrim(coalesce(p_vendor_name,'')),''),document_total=p_document_total,
      extraction_method='manual_entry' where id=p_id returning * into po;
    delete from public.purchase_order_items where purchase_order_id=p_id;
  end if;
  for line in select value from pg_catalog.jsonb_array_elements(p_items) loop
    if pg_catalog.jsonb_typeof(line) is distinct from 'object'
       or pg_catalog.btrim(coalesce(line->>'sku',''))=''
       or pg_catalog.btrim(coalesce(line->>'description',''))=''
       or coalesce(line->>'quantity','') !~ '^[0-9]+([.][0-9]{1,3})?$'
       or coalesce(line->>'unit_price','') !~ '^[0-9]+([.][0-9]{1,2})?$'
       or coalesce(line->>'line_total','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception using errcode='22023',message='Invalid line item';
    end if;
    n:=n+1;
    insert into public.purchase_order_items(purchase_order_id,line_number,sku,description,quantity,unit_price,line_total)
      values(po.id,n,pg_catalog.btrim(line->>'sku'),pg_catalog.btrim(line->>'description'),
        (line->>'quantity')::numeric(12,3),(line->>'unit_price')::numeric(14,2),(line->>'line_total')::numeric(14,2));
  end loop;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(i) order by i.line_number),'[]'::jsonb) into result_items
    from public.purchase_order_items i where i.purchase_order_id=po.id;
  return pg_catalog.jsonb_build_object('outcome',case when p_id is null then 'created' else 'updated' end,
    'purchaseOrder',pg_catalog.to_jsonb(po),'lineItems',result_items);
end $$;
revoke all on function public.save_purchase_order_draft(uuid,timestamptz,text,date,text,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.save_purchase_order_draft(uuid,timestamptz,text,date,text,numeric,jsonb) to authenticated;
comment on table public.purchase_order_status_history is 'Append-only audit of submit and review transitions; direct writes are not granted.';
