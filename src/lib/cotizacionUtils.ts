export const formatMXN = (n: number): string => {
  const v = Number(n) || 0;
  const hasDecimals = Math.round(v) !== v;
  return `$${v.toLocaleString('es-MX', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
};

export interface CotizacionItemCalc {
  precio_unitario: number;
  cantidad: number;
}

export const calcularTotales = (
  items: CotizacionItemCalc[],
  descuentoPct: number,
  ivaPct: number,
  cargoServicio: number
) => {
  const subtotal = items.reduce(
    (acc, it) => acc + (Number(it.precio_unitario) || 0) * (Number(it.cantidad) || 0),
    0
  );
  const monto_descuento = subtotal * ((Number(descuentoPct) || 0) / 100);
  const base_gravable = subtotal - monto_descuento;
  const monto_iva = base_gravable * ((Number(ivaPct) || 0) / 100);
  const total = base_gravable + monto_iva + (Number(cargoServicio) || 0);
  return {
    subtotal: Number(subtotal.toFixed(2)),
    monto_descuento: Number(monto_descuento.toFixed(2)),
    base_gravable: Number(base_gravable.toFixed(2)),
    monto_iva: Number(monto_iva.toFixed(2)),
    total: Number(total.toFixed(2)),
  };
};
