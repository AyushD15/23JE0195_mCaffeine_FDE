-- Creator write access for purchase orders and line items, plus private PO PDF
-- storage. This migration relies on the already-applied 4A data model.

-- Reassert safe defaults. Only approved PO content columns are granted to
-- authenticated clients below; ownership, state, IDs, and timestamps use DB
-- defaults or the existing updated_at trigger.
alter table public.purchase_orders
  alter column id set default pg_catalog.gen_random_uuid(),
  alter column creator_id set default auth.uid(),
  alter column status set default 'DRAFT'::public.po_status,
  alter column created_at set default pg_catalog.now(),
  alter column updated_at set default pg_catalog.now();

-- The persisted storage reference is either absent or exactly the deterministic
-- object key for this PO. It cannot contain arbitrary URLs or other paths.
alter table public.purchase_orders
  add constraint purchase_orders_pdf_storage_path_matches_po
  check (
    pdf_storage_path is null
    or pdf_storage_path = creator_id::text || '/' || id::text || '/original.pdf'
  );

alter table public.purchase_orders enable row level security;
alter table public.purchase_orders force row level security;

drop policy if exists purchase_orders_insert_creator_draft
  on public.purchase_orders;
create policy purchase_orders_insert_creator_draft
  on public.purchase_orders
  for insert
  to authenticated
  with check (
    private.has_current_user_role('CREATOR'::public.app_role)
    and creator_id = (select auth.uid())
    and status = 'DRAFT'::public.po_status
  );

drop policy if exists purchase_orders_update_creator_editable
  on public.purchase_orders;
create policy purchase_orders_update_creator_editable
  on public.purchase_orders
  for update
  to authenticated
  using (
    private.has_current_user_role('CREATOR'::public.app_role)
    and creator_id = (select auth.uid())
    and status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
  )
  with check (
    private.has_current_user_role('CREATOR'::public.app_role)
    and creator_id = (select auth.uid())
    and status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
  );

-- Remove table-level writes, then grant only the content columns that a Creator
-- may supply. The existing SELECT grant and SELECT policy are preserved.
revoke insert, update, delete on table public.purchase_orders
  from public, anon, authenticated;
revoke insert (
  id, creator_id, po_number, normalized_po_number, status, created_at,
  updated_at, po_date, vendor_name, document_total, extraction_method,
  pdf_storage_path
) on table public.purchase_orders from public, anon, authenticated;
revoke update (
  id, creator_id, po_number, normalized_po_number, status, created_at,
  updated_at, po_date, vendor_name, document_total, extraction_method,
  pdf_storage_path
) on table public.purchase_orders from public, anon, authenticated;
grant select on table public.purchase_orders to authenticated;
grant insert (
  po_number,
  po_date,
  vendor_name,
  document_total,
  extraction_method,
  pdf_storage_path
) on table public.purchase_orders to authenticated;
grant update (
  po_number,
  po_date,
  vendor_name,
  document_total,
  extraction_method,
  pdf_storage_path
) on table public.purchase_orders to authenticated;

alter table public.purchase_order_items enable row level security;
alter table public.purchase_order_items force row level security;

drop policy if exists purchase_order_items_select_visible_parent
  on public.purchase_order_items;
create policy purchase_order_items_select_visible_parent
  on public.purchase_order_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.id = purchase_order_items.purchase_order_id
    )
  );

drop policy if exists purchase_order_items_insert_creator_editable
  on public.purchase_order_items;
create policy purchase_order_items_insert_creator_editable
  on public.purchase_order_items
  for insert
  to authenticated
  with check (
    private.has_current_user_role('CREATOR'::public.app_role)
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.id = purchase_order_items.purchase_order_id
        and parent_po.creator_id = (select auth.uid())
        and parent_po.status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
    )
  );

drop policy if exists purchase_order_items_update_creator_editable
  on public.purchase_order_items;
create policy purchase_order_items_update_creator_editable
  on public.purchase_order_items
  for update
  to authenticated
  using (
    private.has_current_user_role('CREATOR'::public.app_role)
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.id = purchase_order_items.purchase_order_id
        and parent_po.creator_id = (select auth.uid())
        and parent_po.status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
    )
  )
  with check (
    private.has_current_user_role('CREATOR'::public.app_role)
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.id = purchase_order_items.purchase_order_id
        and parent_po.creator_id = (select auth.uid())
        and parent_po.status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
    )
  );

drop policy if exists purchase_order_items_delete_creator_editable
  on public.purchase_order_items;
create policy purchase_order_items_delete_creator_editable
  on public.purchase_order_items
  for delete
  to authenticated
  using (
    private.has_current_user_role('CREATOR'::public.app_role)
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.id = purchase_order_items.purchase_order_id
        and parent_po.creator_id = (select auth.uid())
        and parent_po.status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
    )
  );

revoke all privileges on table public.purchase_order_items
  from public, anon, authenticated;
revoke insert (
  id, purchase_order_id, line_number, sku, description, quantity,
  unit_price, line_total, created_at, updated_at
) on table public.purchase_order_items from public, anon, authenticated;
revoke update (
  id, purchase_order_id, line_number, sku, description, quantity,
  unit_price, line_total, created_at, updated_at
) on table public.purchase_order_items from public, anon, authenticated;
grant select on table public.purchase_order_items to authenticated;
grant insert (
  purchase_order_id,
  line_number,
  sku,
  description,
  quantity,
  unit_price,
  line_total
) on table public.purchase_order_items to authenticated;
grant update (
  line_number,
  sku,
  description,
  quantity,
  unit_price,
  line_total
) on table public.purchase_order_items to authenticated;
grant delete on table public.purchase_order_items to authenticated;

-- Supabase documents storage.buckets as SQL-manageable. Do not overwrite an
-- existing bucket: accept only the exact required private configuration.
do $$
declare
  matching_rows integer;
  existing_bucket storage.buckets%rowtype;
begin
  select count(*)
    into matching_rows
  from storage.buckets
  where id = 'purchase-order-pdfs'
     or name = 'purchase-order-pdfs';

  if matching_rows > 1 then
    raise exception 'Storage bucket purchase-order-pdfs has conflicting id/name rows.';
  elsif matching_rows = 1 then
    select *
      into existing_bucket
    from storage.buckets
    where id = 'purchase-order-pdfs'
       or name = 'purchase-order-pdfs';

    if existing_bucket.id is distinct from 'purchase-order-pdfs'
       or existing_bucket.name is distinct from 'purchase-order-pdfs'
       or existing_bucket.public is distinct from false
       or existing_bucket.file_size_limit is distinct from 5242880::bigint
       or existing_bucket.allowed_mime_types is distinct from array['application/pdf']::text[] then
      raise exception 'Storage bucket purchase-order-pdfs exists with incompatible settings.';
    end if;
  else
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    ) values (
      'purchase-order-pdfs',
      'purchase-order-pdfs',
      false,
      5242880,
      array['application/pdf']::text[]
    );
  end if;
end;
$$;

-- storage.objects is managed by Supabase Storage and already has RLS enabled.
-- These policies are scoped to one private bucket and use exact string path
-- comparisons, so arbitrary object names are never cast to UUID.
drop policy if exists purchase_order_pdfs_insert_creator_editable
  on storage.objects;
create policy purchase_order_pdfs_insert_creator_editable
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'purchase-order-pdfs'
    and private.has_current_user_role('CREATOR'::public.app_role)
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.creator_id = (select auth.uid())
        and parent_po.status in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status)
        and parent_po.pdf_storage_path = name
        and name = parent_po.creator_id::text || '/' || parent_po.id::text || '/original.pdf'
    )
  );

drop policy if exists purchase_order_pdfs_select_visible_parent
  on storage.objects;
create policy purchase_order_pdfs_select_visible_parent
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'purchase-order-pdfs'
    and exists (
      select 1
      from public.purchase_orders as parent_po
      where parent_po.pdf_storage_path = name
        and name = parent_po.creator_id::text || '/' || parent_po.id::text || '/original.pdf'
        and (
          (
            private.has_current_user_role('CREATOR'::public.app_role)
            and parent_po.creator_id = (select auth.uid())
          )
          or (
            private.has_current_user_role('APPROVER'::public.app_role)
            and parent_po.status = 'SUBMITTED'::public.po_status
          )
        )
    )
  );
