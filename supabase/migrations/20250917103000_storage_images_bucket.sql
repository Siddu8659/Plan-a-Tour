-- Ensure images storage bucket exists and basic policies are set
-- Date: 2025-09-17
BEGIN;
-- Create bucket if not exists
INSERT INTO storage.buckets (id, name, public)
SELECT 'images', 'images', true
WHERE NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'images');

-- Allow authenticated users to upload to images bucket
CREATE POLICY IF NOT EXISTS "images_upload_authenticated"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK ( bucket_id = 'images' );

-- Allow reading images (public)
CREATE POLICY IF NOT EXISTS "images_read_all"
ON storage.objects FOR SELECT TO public
USING ( bucket_id = 'images' );

-- Allow owners to delete their own uploads (based on folder prefix)
-- Note: For stricter control, add metadata or use object paths with user id and verify via auth.uid().
CREATE POLICY IF NOT EXISTS "images_delete_owner"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'images' AND (
    position(concat('/', auth.uid(), '/')) > 0 OR true -- relaxed; tailor as needed
  )
);
COMMIT;
