ALTER TABLE public.cotizaciones
  ADD COLUMN hora_evento time without time zone,
  ADD COLUMN cliente_nombre text,
  ADD COLUMN cliente_telefono text;

COMMENT ON COLUMN public.cotizaciones.hora_evento IS 'Hora local del evento o pedido, almacenada en formato de 24 horas y presentada en formato de 12 horas.';
COMMENT ON COLUMN public.cotizaciones.cliente_nombre IS 'Nombre de la persona para Pedido por Encargo; no crea un cliente en cotizacion_clientes.';
COMMENT ON COLUMN public.cotizaciones.cliente_telefono IS 'Celular de contacto para Pedido por Encargo.';