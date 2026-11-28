-- Temporary, deterministic authorization fixtures. Run only in the test project.
-- This script is idempotent and refuses to reuse a fixture ID/PO number that
-- belongs to a different row or account.

do $$
declare
  missing_accounts text;
  missing_profiles text;
begin
  select string_agg(expected.email, ', ' order by expected.email)
    into missing_accounts
  from (
    values
      ('creator1@example.com'),
      ('creator2@example.com'),
      ('approver1@example.com'),
      ('lead1@example.com')
  ) as expected(email)
  where not exists (
    select 1 from auth.users as auth_user where auth_user.email = expected.email
  );

  if missing_accounts is not null then
    raise exception 'Missing required Auth account(s): %', missing_accounts;
  end if;

  select string_agg(expected.email, ', ' order by expected.email)
    into missing_profiles
  from (
    values
      ('creator1@example.com'),
      ('creator2@example.com'),
      ('approver1@example.com'),
      ('lead1@example.com')
  ) as expected(email)
  join auth.users as auth_user on auth_user.email = expected.email
  where not exists (
    select 1 from public.profiles as profile where profile.id = auth_user.id
  );

  if missing_profiles is not null then
    raise exception 'Missing required profile row(s): %', missing_profiles;
  end if;

  if exists (
    with expected(id, email, po_number, status) as (
      values
        ('00000000-0000-4000-8000-00000000a101'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-DRAFT-20261128', 'DRAFT'::public.po_status),
        ('00000000-0000-4000-8000-00000000a102'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-SUBMITTED-20261128', 'SUBMITTED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a103'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-REJECTED-20261128', 'REJECTED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a104'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-APPROVED-20261128', 'APPROVED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a201'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-DRAFT-20261128', 'DRAFT'::public.po_status),
        ('00000000-0000-4000-8000-00000000a202'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-SUBMITTED-20261128', 'SUBMITTED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a203'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-REJECTED-20261128', 'REJECTED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a204'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-APPROVED-20261128', 'APPROVED'::public.po_status),
        ('00000000-0000-4000-8000-00000000a301'::uuid, 'lead1@example.com', 'TEST-AUTHZ-L1-DRAFT-20261128', 'DRAFT'::public.po_status),
        ('00000000-0000-4000-8000-00000000a401'::uuid, 'approver1@example.com', 'TEST-AUTHZ-A1-DRAFT-20261128', 'DRAFT'::public.po_status)
    )
    select 1
    from expected
    join auth.users as auth_user on auth_user.email = expected.email
    join public.purchase_orders as existing on existing.id = expected.id
    where existing.creator_id <> auth_user.id
       or existing.po_number <> expected.po_number
       or existing.status <> expected.status
  ) then
    raise exception 'A deterministic authorization fixture ID is already used by a different PO row.';
  end if;

  if exists (
    with expected(id, email, po_number) as (
      values
        ('00000000-0000-4000-8000-00000000a101'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-DRAFT-20261128'),
        ('00000000-0000-4000-8000-00000000a102'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-SUBMITTED-20261128'),
        ('00000000-0000-4000-8000-00000000a103'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-REJECTED-20261128'),
        ('00000000-0000-4000-8000-00000000a104'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-APPROVED-20261128'),
        ('00000000-0000-4000-8000-00000000a201'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-DRAFT-20261128'),
        ('00000000-0000-4000-8000-00000000a202'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-SUBMITTED-20261128'),
        ('00000000-0000-4000-8000-00000000a203'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-REJECTED-20261128'),
        ('00000000-0000-4000-8000-00000000a204'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-APPROVED-20261128'),
        ('00000000-0000-4000-8000-00000000a301'::uuid, 'lead1@example.com', 'TEST-AUTHZ-L1-DRAFT-20261128'),
        ('00000000-0000-4000-8000-00000000a401'::uuid, 'approver1@example.com', 'TEST-AUTHZ-A1-DRAFT-20261128')
    )
    select 1
    from expected
    join public.purchase_orders as existing
      on existing.normalized_po_number = upper(regexp_replace(expected.po_number, '[[:space:]]+', '', 'g'))
    where existing.id <> expected.id
  ) then
    raise exception 'A deterministic authorization fixture PO number is already used by another row.';
  end if;
end;
$$;

insert into public.purchase_orders (id, creator_id, po_number, status)
select
  expected.id,
  auth_user.id,
  expected.po_number,
  expected.status
from (
  values
    ('00000000-0000-4000-8000-00000000a101'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-DRAFT-20261128', 'DRAFT'::public.po_status),
    ('00000000-0000-4000-8000-00000000a102'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-SUBMITTED-20261128', 'SUBMITTED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a103'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-REJECTED-20261128', 'REJECTED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a104'::uuid, 'creator1@example.com', 'TEST-AUTHZ-C1-APPROVED-20261128', 'APPROVED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a201'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-DRAFT-20261128', 'DRAFT'::public.po_status),
    ('00000000-0000-4000-8000-00000000a202'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-SUBMITTED-20261128', 'SUBMITTED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a203'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-REJECTED-20261128', 'REJECTED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a204'::uuid, 'creator2@example.com', 'TEST-AUTHZ-C2-APPROVED-20261128', 'APPROVED'::public.po_status),
    ('00000000-0000-4000-8000-00000000a301'::uuid, 'lead1@example.com', 'TEST-AUTHZ-L1-DRAFT-20261128', 'DRAFT'::public.po_status),
    ('00000000-0000-4000-8000-00000000a401'::uuid, 'approver1@example.com', 'TEST-AUTHZ-A1-DRAFT-20261128', 'DRAFT'::public.po_status)
) as expected(id, email, po_number, status)
join auth.users as auth_user on auth_user.email = expected.email
on conflict (id) do nothing;

select
  purchase_order.id,
  auth_user.email as creator_email,
  purchase_order.po_number,
  purchase_order.status
from public.purchase_orders as purchase_order
join auth.users as auth_user on auth_user.id = purchase_order.creator_id
where purchase_order.id in (
  '00000000-0000-4000-8000-00000000a101'::uuid,
  '00000000-0000-4000-8000-00000000a102'::uuid,
  '00000000-0000-4000-8000-00000000a103'::uuid,
  '00000000-0000-4000-8000-00000000a104'::uuid,
  '00000000-0000-4000-8000-00000000a201'::uuid,
  '00000000-0000-4000-8000-00000000a202'::uuid,
  '00000000-0000-4000-8000-00000000a203'::uuid,
  '00000000-0000-4000-8000-00000000a204'::uuid,
  '00000000-0000-4000-8000-00000000a301'::uuid,
  '00000000-0000-4000-8000-00000000a401'::uuid
)
order by purchase_order.id;
