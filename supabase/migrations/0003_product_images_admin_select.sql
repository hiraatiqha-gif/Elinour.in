-- Supabase Storage needs SELECT (in addition to DELETE) on storage.objects for
-- remove() to work; without it deletes silently remove nothing. Public image
-- URLs don't depend on this — they're served because the bucket is public.
drop policy if exists "product-images: admin select" on storage.objects;
create policy "product-images: admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
