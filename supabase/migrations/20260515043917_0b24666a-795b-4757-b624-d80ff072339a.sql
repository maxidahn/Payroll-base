ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS sucursal text NULL;
CREATE INDEX IF NOT EXISTS idx_menu_items_sucursal ON public.menu_items(sucursal);