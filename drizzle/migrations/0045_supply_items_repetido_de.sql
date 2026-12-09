ALTER TABLE public.supply_items
ADD COLUMN repetido_de uuid NULL REFERENCES public.supply_items(id) ON DELETE SET NULL;