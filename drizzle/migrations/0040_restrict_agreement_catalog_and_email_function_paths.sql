ALTER POLICY convenio_beneficios_read ON public.convenio_beneficios USING (public.has_role(auth.uid(), 'admin'));
ALTER POLICY convenio_tipos_read ON public.convenio_tipos USING (public.has_role(auth.uid(), 'admin'));
ALTER FUNCTION public.delete_email(text,bigint) SET search_path = '';
ALTER FUNCTION public.enqueue_email(text,jsonb) SET search_path = '';
ALTER FUNCTION public.move_to_dlq(text,text,bigint,jsonb) SET search_path = '';
ALTER FUNCTION public.read_email_batch(text,integer,integer) SET search_path = '';