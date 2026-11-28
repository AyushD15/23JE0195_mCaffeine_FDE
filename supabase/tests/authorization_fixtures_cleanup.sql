-- Removes only the deterministic rows created by authorization_fixtures.sql.
-- The matching ID, account owner, and PO number must all agree.

with fixture_rows(id, email, po_number) as (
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
delete from public.purchase_orders as purchase_order
using fixture_rows as fixture, auth.users as auth_user
where purchase_order.id = fixture.id
  and purchase_order.creator_id = auth_user.id
  and auth_user.email = fixture.email
  and purchase_order.po_number = fixture.po_number;
