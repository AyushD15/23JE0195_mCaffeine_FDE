-- Purchase order fields and normalized line items.
-- Existing records are intentionally left NULL for fields whose source values
-- are not known; this migration does not fabricate PO data.

alter table public.purchase_orders
  add column po_date date,
  add column vendor_name text,
  add column document_total numeric(14, 2),
  add column extraction_method text,
  add column pdf_storage_path text;

alter table public.purchase_orders
  add constraint purchase_orders_vendor_name_not_blank
    check (vendor_name is null or pg_catalog.btrim(vendor_name) <> ''),
  add constraint purchase_orders_document_total_nonnegative
    check (document_total is null or document_total >= 0);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null
    references public.purchase_orders (id) on delete cascade,
  line_number integer not null,
  sku text not null,
  description text not null,
  quantity numeric(12, 3) not null,
  unit_price numeric(14, 2) not null,
  line_total numeric(14, 2) not null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint purchase_order_items_line_number_positive check (line_number > 0),
  constraint purchase_order_items_sku_not_blank check (pg_catalog.btrim(sku) <> ''),
  constraint purchase_order_items_description_not_blank
    check (pg_catalog.btrim(description) <> ''),
  constraint purchase_order_items_quantity_positive check (quantity > 0),
  constraint purchase_order_items_unit_price_positive check (unit_price > 0),
  constraint purchase_order_items_line_total_nonnegative check (line_total >= 0),
  constraint purchase_order_items_po_line_number_key
    unique (purchase_order_id, line_number)
);

create index purchase_order_items_purchase_order_line_idx
  on public.purchase_order_items (purchase_order_id, line_number);

create trigger purchase_order_items_set_updated_at
  before update on public.purchase_order_items
  for each row execute function public.set_updated_at();

-- Keep the new child table inaccessible to the Data API until an explicit,
-- owner-aware read/write policy migration is reviewed and applied.
alter table public.purchase_order_items enable row level security;
alter table public.purchase_order_items force row level security;
revoke all privileges on table public.purchase_order_items
  from public, anon, authenticated;

comment on column public.purchase_orders.document_total is
  'Printed total from the source PO; kept separate from the sum of line totals.';
comment on column public.purchase_orders.extraction_method is
  'Method used to populate the PO, such as text_layer or manual_entry; nullable for legacy records.';
comment on column public.purchase_orders.pdf_storage_path is
  'Private object-storage key, not a public URL; nullable until a PDF is stored.';
comment on column public.purchase_order_items.quantity is
  'Positive quantity stored to three decimal places; application validation uses the same precision.';
comment on column public.purchase_order_items.unit_price is
  'Positive unit price in rupees, stored exactly to paise.';
comment on column public.purchase_order_items.line_total is
  'Printed or confirmed line total in rupees, stored exactly to paise.';
comment on table public.purchase_order_items is
  'PO line items ordered by line_number. RLS is enabled with no client policies until the write migration.';
