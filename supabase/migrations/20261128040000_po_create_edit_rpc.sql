-- Atomic creator-only PO creation and editing. These SECURITY INVOKER
-- functions preserve the caller's table grants and RLS policies.

-- Keep old rows readable even if they contain only the original minimal PO
-- fields. NOT VALID skips the initial scan, while PostgreSQL still enforces
-- these checks for every newly inserted or updated row.
alter table public.purchase_orders
  alter column extraction_method set default 'manual_entry';

alter table public.purchase_orders
  add constraint purchase_orders_complete_header_check
  check (
    po_number is not null
    and po_number ~ '[^[:space:]]'
    and po_date is not null
    and pg_catalog.isfinite(po_date)
    and vendor_name is not null
    and vendor_name ~ '[^[:space:]]'
    and document_total is not null
    and document_total >= 0
    and extraction_method is not null
    and extraction_method ~ '[^[:space:]]'
  ) not valid;

alter table public.purchase_order_items
  add constraint purchase_order_items_line_arithmetic_check
  check (line_total = pg_catalog.round(quantity * unit_price, 2)) not valid;

create or replace function public.create_purchase_order_with_items(
  p_po_number text,
  p_po_date date,
  p_vendor_name text,
  p_document_total numeric,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_po public.purchase_orders%rowtype;
  item jsonb;
  item_number integer := 0;
  result_items jsonb;
  raw_quantity text;
  raw_unit_price text;
  raw_line_total text;
  quantity_value numeric;
  unit_price_value numeric;
  line_total_value numeric;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if not private.has_current_user_role('CREATOR'::public.app_role) then
    raise exception using errcode = '42501', message = 'Creator role required';
  end if;
  if pg_catalog.jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Items must be a JSON array';
  end if;
  if p_po_number is null or p_po_number !~ '[^[:space:]]' then
    raise exception using errcode = '22023', message = 'PO number is required';
  end if;
  if p_po_date is null or not pg_catalog.isfinite(p_po_date) then
    raise exception using errcode = '22023', message = 'PO date is required';
  end if;
  if p_vendor_name is null or p_vendor_name !~ '[^[:space:]]' then
    raise exception using errcode = '22023', message = 'Vendor name is required';
  end if;
  if p_document_total is null or p_document_total < 0 then
    raise exception using errcode = '22023', message = 'Document total must be nonnegative';
  end if;
  if pg_catalog.scale(p_document_total) > 2 then
    raise exception using errcode = '22003', message = 'Monetary precision is invalid';
  end if;
  if p_document_total > 999999999999.99::numeric then
    raise exception using errcode = '22003', message = 'Monetary value is out of range';
  end if;

  insert into public.purchase_orders (
    po_number, po_date, vendor_name, document_total, extraction_method
  ) values (
    p_po_number, p_po_date, p_vendor_name, p_document_total, 'manual_entry'
  )
  returning * into created_po;

  for item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(item) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Line item is invalid';
    end if;
    if pg_catalog.jsonb_typeof(item -> 'sku') is distinct from 'string'
       or (item ->> 'sku') !~ '[^[:space:]]'
       or pg_catalog.jsonb_typeof(item -> 'description') is distinct from 'string'
       or (item ->> 'description') !~ '[^[:space:]]' then
      raise exception using errcode = '22023', message = 'Line item is invalid';
    end if;

    raw_quantity := item ->> 'quantity';
    raw_unit_price := item ->> 'unit_price';
    raw_line_total := item ->> 'line_total';
    if pg_catalog.jsonb_typeof(item -> 'quantity') is distinct from 'string'
       or raw_quantity !~ '^[+-]?[0-9]+([.][0-9]+)?$'
       or pg_catalog.jsonb_typeof(item -> 'unit_price') is distinct from 'string'
       or raw_unit_price !~ '^[+-]?[0-9]+([.][0-9]+)?$'
       or pg_catalog.jsonb_typeof(item -> 'line_total') is distinct from 'string'
       or raw_line_total !~ '^[+-]?[0-9]+([.][0-9]+)?$' then
      raise exception using errcode = '22023', message = 'Line item amount is invalid';
    end if;
    quantity_value := raw_quantity::numeric;
    unit_price_value := raw_unit_price::numeric;
    line_total_value := raw_line_total::numeric;
    if pg_catalog.scale(quantity_value) > 3
       or pg_catalog.scale(unit_price_value) > 2
       or pg_catalog.scale(line_total_value) > 2 then
      raise exception using errcode = '22003', message = 'Line item precision is invalid';
    end if;
    if quantity_value <= 0
       or unit_price_value <= 0
       or line_total_value < 0 then
      raise exception using errcode = '22023', message = 'Line item values are out of range';
    end if;
    if quantity_value > 999999999.999::numeric
       or unit_price_value > 999999999999.99::numeric
       or line_total_value > 999999999999.99::numeric then
      raise exception using errcode = '22003', message = 'Line item value is out of range';
    end if;
    if pg_catalog.round(quantity_value * unit_price_value, 2) <> line_total_value then
      raise exception using errcode = '23514', message = 'Line item arithmetic is invalid';
    end if;

    item_number := item_number + 1;
    insert into public.purchase_order_items (
      purchase_order_id, line_number, sku, description, quantity, unit_price, line_total
    ) values (
      created_po.id,
      item_number,
      item ->> 'sku',
      item ->> 'description',
      (item ->> 'quantity')::numeric(12, 3),
      (item ->> 'unit_price')::numeric(14, 2),
      (item ->> 'line_total')::numeric(14, 2)
    );
  end loop;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', line.id,
        'purchase_order_id', line.purchase_order_id,
        'line_number', line.line_number,
        'sku', line.sku,
        'description', line.description,
        'quantity', line.quantity::text,
        'unit_price', line.unit_price::text,
        'line_total', line.line_total::text,
        'created_at', line.created_at,
        'updated_at', line.updated_at
      ) order by line.line_number
    ), '[]'::jsonb
  ) into result_items
  from public.purchase_order_items as line
  where line.purchase_order_id = created_po.id;

  return pg_catalog.jsonb_build_object(
    'purchaseOrder', pg_catalog.jsonb_build_object(
      'id', created_po.id,
      'creator_id', created_po.creator_id,
      'po_number', created_po.po_number,
      'normalized_po_number', created_po.normalized_po_number,
      'po_date', created_po.po_date,
      'vendor_name', created_po.vendor_name,
      'document_total', created_po.document_total::text,
      'extraction_method', created_po.extraction_method,
      'pdf_storage_path', created_po.pdf_storage_path,
      'status', created_po.status,
      'created_at', created_po.created_at,
      'updated_at', created_po.updated_at
    ),
    'lineItems', result_items
  );
end;
$$;

create or replace function public.update_purchase_order_with_items(
  p_id uuid,
  p_expected_updated_at timestamptz,
  p_po_number text,
  p_po_date date,
  p_vendor_name text,
  p_document_total numeric,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_po public.purchase_orders%rowtype;
  updated_po public.purchase_orders%rowtype;
  item jsonb;
  item_number integer := 0;
  result_items jsonb;
  raw_quantity text;
  raw_unit_price text;
  raw_line_total text;
  quantity_value numeric;
  unit_price_value numeric;
  line_total_value numeric;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if not private.has_current_user_role('CREATOR'::public.app_role) then
    raise exception using errcode = '42501', message = 'Creator role required';
  end if;
  select * into current_po
  from public.purchase_orders as po
  where po.id = p_id
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('outcome', 'not_found');
  end if;
  if current_po.creator_id <> (select auth.uid()) then
    return pg_catalog.jsonb_build_object('outcome', 'not_found');
  end if;
  if current_po.status not in ('DRAFT'::public.po_status, 'REJECTED'::public.po_status) then
    return pg_catalog.jsonb_build_object('outcome', 'locked');
  end if;
  if current_po.updated_at is distinct from p_expected_updated_at then
    return pg_catalog.jsonb_build_object('outcome', 'conflict');
  end if;
  if pg_catalog.jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Items must be a JSON array';
  end if;
  if p_po_number is null or p_po_number !~ '[^[:space:]]' then
    raise exception using errcode = '22023', message = 'PO number is required';
  end if;
  if p_po_date is null or not pg_catalog.isfinite(p_po_date) then
    raise exception using errcode = '22023', message = 'PO date is required';
  end if;
  if p_vendor_name is null or p_vendor_name !~ '[^[:space:]]' then
    raise exception using errcode = '22023', message = 'Vendor name is required';
  end if;
  if p_document_total is null or p_document_total < 0 then
    raise exception using errcode = '22023', message = 'Document total must be nonnegative';
  end if;
  if pg_catalog.scale(p_document_total) > 2 then
    raise exception using errcode = '22003', message = 'Monetary precision is invalid';
  end if;
  if p_document_total > 999999999999.99::numeric then
    raise exception using errcode = '22003', message = 'Monetary value is out of range';
  end if;

  update public.purchase_orders as po
  set po_number = p_po_number,
      po_date = p_po_date,
      vendor_name = p_vendor_name,
      document_total = p_document_total,
      extraction_method = 'manual_entry'
  where po.id = p_id
  returning * into updated_po;

  delete from public.purchase_order_items as line
  where line.purchase_order_id = p_id;

  for item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(item) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Line item is invalid';
    end if;
    if pg_catalog.jsonb_typeof(item -> 'sku') is distinct from 'string'
       or (item ->> 'sku') !~ '[^[:space:]]'
       or pg_catalog.jsonb_typeof(item -> 'description') is distinct from 'string'
       or (item ->> 'description') !~ '[^[:space:]]' then
      raise exception using errcode = '22023', message = 'Line item is invalid';
    end if;

    raw_quantity := item ->> 'quantity';
    raw_unit_price := item ->> 'unit_price';
    raw_line_total := item ->> 'line_total';
    if pg_catalog.jsonb_typeof(item -> 'quantity') is distinct from 'string'
       or raw_quantity !~ '^[+-]?[0-9]+([.][0-9]+)?$'
       or pg_catalog.jsonb_typeof(item -> 'unit_price') is distinct from 'string'
       or raw_unit_price !~ '^[+-]?[0-9]+([.][0-9]+)?$'
       or pg_catalog.jsonb_typeof(item -> 'line_total') is distinct from 'string'
       or raw_line_total !~ '^[+-]?[0-9]+([.][0-9]+)?$' then
      raise exception using errcode = '22023', message = 'Line item amount is invalid';
    end if;
    quantity_value := raw_quantity::numeric;
    unit_price_value := raw_unit_price::numeric;
    line_total_value := raw_line_total::numeric;
    if pg_catalog.scale(quantity_value) > 3
       or pg_catalog.scale(unit_price_value) > 2
       or pg_catalog.scale(line_total_value) > 2 then
      raise exception using errcode = '22003', message = 'Line item precision is invalid';
    end if;
    if quantity_value <= 0
       or unit_price_value <= 0
       or line_total_value < 0 then
      raise exception using errcode = '22023', message = 'Line item values are out of range';
    end if;
    if quantity_value > 999999999.999::numeric
       or unit_price_value > 999999999999.99::numeric
       or line_total_value > 999999999999.99::numeric then
      raise exception using errcode = '22003', message = 'Line item value is out of range';
    end if;
    if pg_catalog.round(quantity_value * unit_price_value, 2) <> line_total_value then
      raise exception using errcode = '23514', message = 'Line item arithmetic is invalid';
    end if;

    item_number := item_number + 1;
    insert into public.purchase_order_items (
      purchase_order_id, line_number, sku, description, quantity, unit_price, line_total
    ) values (
      p_id,
      item_number,
      item ->> 'sku',
      item ->> 'description',
      (item ->> 'quantity')::numeric(12, 3),
      (item ->> 'unit_price')::numeric(14, 2),
      (item ->> 'line_total')::numeric(14, 2)
    );
  end loop;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', line.id,
        'purchase_order_id', line.purchase_order_id,
        'line_number', line.line_number,
        'sku', line.sku,
        'description', line.description,
        'quantity', line.quantity::text,
        'unit_price', line.unit_price::text,
        'line_total', line.line_total::text,
        'created_at', line.created_at,
        'updated_at', line.updated_at
      ) order by line.line_number
    ), '[]'::jsonb
  ) into result_items
  from public.purchase_order_items as line
  where line.purchase_order_id = p_id;

  return pg_catalog.jsonb_build_object(
    'outcome', 'updated',
    'purchaseOrder', pg_catalog.jsonb_build_object(
      'id', updated_po.id,
      'creator_id', updated_po.creator_id,
      'po_number', updated_po.po_number,
      'normalized_po_number', updated_po.normalized_po_number,
      'po_date', updated_po.po_date,
      'vendor_name', updated_po.vendor_name,
      'document_total', updated_po.document_total::text,
      'extraction_method', updated_po.extraction_method,
      'pdf_storage_path', updated_po.pdf_storage_path,
      'status', updated_po.status,
      'created_at', updated_po.created_at,
      'updated_at', updated_po.updated_at
    ),
    'lineItems', result_items
  );
end;
$$;

revoke all on function public.create_purchase_order_with_items(text, date, text, numeric, jsonb)
  from public, anon, authenticated;
revoke all on function public.update_purchase_order_with_items(uuid, timestamptz, text, date, text, numeric, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_purchase_order_with_items(text, date, text, numeric, jsonb)
  to authenticated;
grant execute on function public.update_purchase_order_with_items(uuid, timestamptz, text, date, text, numeric, jsonb)
  to authenticated;

comment on function public.create_purchase_order_with_items(text, date, text, numeric, jsonb) is
  'Atomically creates a DRAFT manual-entry PO and its ordered line items under caller RLS.';
comment on function public.update_purchase_order_with_items(uuid, timestamptz, text, date, text, numeric, jsonb) is
  'Atomically replaces editable PO content and line items with optimistic concurrency under caller RLS.';
