# PO write and private storage security

This document describes the policies introduced by migration
`20261128030000_po_write_storage_rls.sql`. It depends on the applied initial,
authorization, and Milestone 4A migrations. It does not add PO APIs or workflow
actions.

## Purchase orders

- INSERT is available to authenticated users with the `CREATOR` role. The
  database supplies `creator_id` from `auth.uid()`, `status` as `DRAFT`, the
  UUID, and timestamps. The `WITH CHECK` policy independently requires that the
  resulting owner is the signed-in user and the status is DRAFT.
- UPDATE is available only to the owning Creator while the existing row is
  DRAFT or REJECTED. Both `USING` and `WITH CHECK` repeat the owner, role, and
  editable-status checks.
- No DELETE policy or delete grant is provided for purchase orders.
- Authenticated SELECT and the existing `purchase_orders_select_by_role`
  policy are preserved. Column-level INSERT/UPDATE grants cover PO content and
  the constrained storage reference only. They omit `id`, `creator_id`,
  `status`, generated `normalized_po_number`, `created_at`, and `updated_at`.
- `pdf_storage_path` must be NULL or exactly
  `<creator-user-uuid>/<purchase-order-uuid>/original.pdf`, checked against the
  row's actual creator and ID. This prevents arbitrary URLs and paths. The
  constraint does not prove that the corresponding object exists.

## Line items

- SELECT is allowed only when the parent PO is visible under the existing PO
  RLS policy. Creators therefore read their own POs; Approvers read submitted
  POs across creators; a user with both roles gets the union.
- INSERT, UPDATE, and DELETE require a Creator role and a parent PO owned by
  `auth.uid()` whose status is DRAFT or REJECTED. UPDATE checks the existing
  and resulting row's parent. Column grants do not permit changing the item ID,
  parent PO reference, or timestamps.
- No parent PO DELETE permission is granted. The line-item FK cascade applies
  only if a privileged operation deletes a parent.

## Private PDF Storage

- Bucket: `purchase-order-pdfs`; `public = false`; maximum file size is exactly
  **5 MiB / 5,242,880 bytes**; allowed MIME type is `application/pdf`.
- Migration creation is conditional. If a bucket with this ID or name already
  exists, its ID, name, privacy, size limit, and MIME list must match exactly;
  otherwise the migration raises an exception without changing that bucket.
- Object names use exactly
  `<creator-user-uuid>/<purchase-order-uuid>/original.pdf`. The policy matches
  the complete path against the parent row and compares text UUIDs; arbitrary
  path strings are not UUID-cast.
- INSERT requires an authenticated Creator and an owned DRAFT/REJECTED PO whose
  `pdf_storage_path` matches the object name. SELECT requires an attached path
  matching the parent PO. Creators can read their own original PDFs at every
  status; Approvers can read PDFs only for SUBMITTED POs. Dual-role users get
  the union of these permissions.
- No UPDATE or DELETE policy is created for `storage.objects`. Normal users
  cannot replace or remove original objects through the Storage API. A future
  replacement/cleanup mechanism would require a separately reviewed policy or
  trusted administrative operation.
- No anonymous policy is created. The bucket is private, so public URL access
  is unavailable. Future retrieval must use an authenticated Storage request
  or a short-lived signed URL issued only after authorization; do not persist or
  expose permanent public URLs.
- Supabase Storage applies RLS to object uploads and downloads. Bucket MIME
  restrictions do not replace server-side PDF signature/content validation;
  that validation belongs to Milestone 4D.

The existing `private.has_current_user_role()` function is used for role checks.
The `private` schema must remain outside the Supabase Data API's exposed
schemas. The repository's `supabase/config.toml` does not add it to the API
schema list; also verify the project's Dashboard API settings do not expose it.

## Read-only verification SQL

Run after applying the migration to inspect policies and grants. This query is
read-only and does not prove runtime RLS behavior; authenticated-session tests
are still required.

```sql
-- Policies on the PO tables and Storage objects.
select
  schemaname,
  tablename,
  policyname,
  roles,
  cmd,
  qual,
  with_check
from pg_catalog.pg_policies
where (schemaname = 'public'
       and tablename in ('purchase_orders', 'purchase_order_items'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

-- Table-level grants relevant to this migration.
select table_schema, table_name, grantee, privilege_type, is_grantable
from information_schema.table_privileges
where (table_schema = 'public'
       and table_name in ('purchase_orders', 'purchase_order_items'))
   or (table_schema = 'storage' and table_name in ('objects', 'buckets'))
order by table_schema, table_name, grantee, privilege_type;

-- Column-level grants on the PO tables.
select table_schema, table_name, column_name, grantee, privilege_type, is_grantable
from information_schema.column_privileges
where table_schema = 'public'
  and table_name in ('purchase_orders', 'purchase_order_items')
order by table_name, column_name, grantee, privilege_type;

-- Confirm bucket configuration.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'purchase-order-pdfs' or name = 'purchase-order-pdfs';
```
