# Payroll — producto base

Nómina y portal del empleado para empresas en México: empleados, nómina quincenal, bonos, deducciones,
adelantos, vacaciones, permisos, asistencia con QR y GPS, incapacidades, aguinaldo, finiquitos, recibos,
documentos, comunicados, calendario y manuales. Módulos opcionales: compras con ticket, insumos,
proveedores, cotizaciones, lista del líder, quejas por QR y reconocimientos.

No calcula impuestos ni timbra CFDI: entrega los números para que el contador haga la parte fiscal.

## Una instalación por cliente
Cada cliente tiene su propio proyecto de Supabase (base, almacenamiento, funciones) y su propio dominio.
La marca (nombre, razón social, RFC, logos, color, remitente, dominio) se carga en
**Configuración → Ficha de la empresa**; el código no trae ninguna marca.

- Alta de una instalación: [docs/ALTA.md](docs/ALTA.md)
- Reglas para quien programa: [AGENTS.md](AGENTS.md)

## Desarrollo
```bash
cp .env.example .env   # datos del proyecto Supabase de pruebas
npm install
npm run dev            # http://localhost:8080
npm run typecheck && npm run lint && npm test && npm run build
```
Las pruebas usan `bun test`. Las de integración (`*.integration.test.js`) solo corren con `SUPABASE_DB_URL`.
