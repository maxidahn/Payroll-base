# src/lib rules
- Closed quotes (`estado = 'cerrada'`) are immutable via DB triggers on `cotizaciones` and `cotizacion_items`; save pending edits before the closing update, and derive PDF/preview stamps from `cotizacionSellos` so both stay consistent.
