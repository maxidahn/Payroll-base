ALTER POLICY "read checklist items" ON public.leader_checklist_items USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated can view suppliers" ON public.suppliers USING (public.is_internal_user(auth.uid()));
ALTER POLICY "pres select" ON public.supply_item_presentations USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Employees can view sucursales" ON public.sucursales USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated can view supply items" ON public.supply_items USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated can view holidays" ON public.holidays USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated users can view announcements" ON public.company_announcements USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated users can view documents" ON public.company_documents USING (public.is_internal_user(auth.uid()));
ALTER POLICY "Authenticated can view company docs" ON storage.objects USING (bucket_id='company_documents' AND public.is_internal_user(auth.uid()));