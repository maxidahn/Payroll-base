CREATE POLICY "club_avatars_own_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'club-avatars' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin_or_hr(auth.uid())));
CREATE POLICY "club_avatars_own_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'club-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "club_avatars_own_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'club-avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'club-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "club_avatars_own_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'club-avatars' AND (storage.foldername(name))[1] = auth.uid()::text);