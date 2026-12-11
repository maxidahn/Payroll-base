ALTER TABLE public.cotizaciones DROP CONSTRAINT IF EXISTS cotizaciones_estado_check;
ALTER TABLE public.cotizaciones ADD CONSTRAINT cotizaciones_estado_check
  CHECK (estado IN ('borrador','enviada','aceptada','rechazada','cerrada'));

CREATE OR REPLACE FUNCTION public.block_closed_cotizacion_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.estado = 'cerrada' THEN
    RAISE EXCEPTION 'La cotización está cerrada y no puede modificarse';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cotizaciones_block_closed_update ON public.cotizaciones;
CREATE TRIGGER cotizaciones_block_closed_update
  BEFORE UPDATE ON public.cotizaciones
  FOR EACH ROW EXECUTE FUNCTION public.block_closed_cotizacion_update();

CREATE OR REPLACE FUNCTION public.block_closed_cotizacion_items()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.cotizacion_id ELSE NEW.cotizacion_id END;
BEGIN
  -- Al eliminar la cotización completa la fila padre ya no existe y se permite la cascada.
  IF EXISTS (SELECT 1 FROM public.cotizaciones c WHERE c.id = v_id AND c.estado = 'cerrada')
     OR (TG_OP = 'UPDATE' AND EXISTS (SELECT 1 FROM public.cotizaciones c WHERE c.id = OLD.cotizacion_id AND c.estado = 'cerrada')) THEN
    RAISE EXCEPTION 'La cotización está cerrada y no puede modificarse';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.block_closed_cotizacion_items() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.block_closed_cotizacion_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS cotizacion_items_block_closed ON public.cotizacion_items;
CREATE TRIGGER cotizacion_items_block_closed
  BEFORE INSERT OR UPDATE OR DELETE ON public.cotizacion_items
  FOR EACH ROW EXECUTE FUNCTION public.block_closed_cotizacion_items();