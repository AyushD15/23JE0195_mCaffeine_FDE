-- Manual cleanup for scripts/test-po-write-storage.mjs.
-- This script never deletes Storage objects. Remove the exact printed object
-- from Storage > purchase-order-pdfs in the Supabase Dashboard first, then run
-- this SQL. Parent deletion cascades only to its line items.
--
-- Exact PO IDs, PO numbers, and owners supplied for the two completed test runs.
-- Do not use wildcards or broaden these identifiers.

begin;

create temporary table po4b_cleanup_targets (
  po_id text not null,
  po_number text not null,
  owner_email text not null
) on commit drop;

insert into po4b_cleanup_targets (po_id, po_number, owner_email) values
  ('38b4170a-a636-4834-b59a-610261aafc9a', 'TEST-4B-30D0D556BFD64E6AA3386AE4A7EB7B92-C1', 'creator1@example.com'),
  ('ff654509-1625-4f72-9eab-83ea31dab7ff', 'TEST-4B-30D0D556BFD64E6AA3386AE4A7EB7B92-C2', 'creator2@example.com'),
  ('fd81a5cb-5354-4717-9509-3a7f72ea50e0', 'TEST-4B-30D0D556BFD64E6AA3386AE4A7EB7B92-LEAD1', 'lead1@example.com'),
  ('b5918a93-087a-45a2-a955-15ad27636a12', 'TEST-4B-ED9990AFCB8149CB967B23D90D23488A-C1', 'creator1@example.com'),
  ('13f4dd7b-681c-438d-87d5-2243626ca191', 'TEST-4B-ED9990AFCB8149CB967B23D90D23488A-C2', 'creator2@example.com'),
  ('f6212164-7818-4ed2-8611-c008047890be', 'TEST-4B-ED9990AFCB8149CB967B23D90D23488A-LEAD1', 'lead1@example.com');

do $$
begin
  if exists (
    select 1 from po4b_cleanup_targets
    where (po_id = '') <> (po_number = '')
  ) then
    raise exception 'Each cleanup target must have both an ID and PO number, or neither.';
  end if;

  if exists (
    select 1 from po4b_cleanup_targets
    where po_id <> ''
      and (po_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or po_number !~ '^TEST-4B-[A-Z0-9-]+$'
        or owner_email not in (
          'creator1@example.com', 'creator2@example.com',
          'approver1@example.com', 'lead1@example.com'
        ))
  ) then
    raise exception 'Cleanup identifiers must be exact UUIDs and TEST-4B PO numbers.';
  end if;

  if exists (
    select 1 from po4b_cleanup_targets
    where po_id <> ''
    group by po_id having count(*) > 1
  ) or exists (
    select 1 from po4b_cleanup_targets
    where po_number <> ''
    group by po_number having count(*) > 1
  ) then
    raise exception 'Duplicate cleanup identifiers were supplied.';
  end if;

  if exists (
    select 1
    from po4b_cleanup_targets as target
    join public.purchase_orders as po
      on po.id::text = target.po_id or po.po_number = target.po_number
    left join auth.users as auth_user on auth_user.id = po.creator_id
    where target.po_id <> ''
      and (po.id::text <> target.po_id
        or po.po_number <> target.po_number
        or auth_user.email is distinct from target.owner_email)
  ) then
    raise exception 'A supplied ID, PO number, and owner do not identify the same PO. Nothing deleted.';
  end if;

  if exists (
    select 1
    from po4b_cleanup_targets as target
    join auth.users as auth_user on auth_user.email = target.owner_email
    join storage.objects as object
      on object.bucket_id = 'purchase-order-pdfs'
     and object.name = auth_user.id::text || '/' || target.po_id || '/original.pdf'
    where target.po_id <> ''
  ) then
    raise exception 'Matching Storage object still exists. Remove its exact path in the Dashboard, then rerun cleanup.';
  end if;
end;
$$;

delete from public.purchase_orders as po
using po4b_cleanup_targets as target, auth.users as auth_user
where target.po_id <> ''
  and po.id::text = target.po_id
  and po.po_number = target.po_number
  and po.creator_id = auth_user.id
  and auth_user.email = target.owner_email
returning po.id, po.po_number;

commit;
