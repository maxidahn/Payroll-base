interface ConsolidatedRow {
  supplierName: string;
  itemName: string;
  unidad: string;
  total: number;
  desglose: { sucursal: string; empleado: string; cantidad: number }[];
}

const escapeHtml = (s: string) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const baseStyles = `
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, 'Segoe UI', Arial, sans-serif; color: #1f2937; margin: 0; padding: 0; }
    h1 { color: #0f766e; margin: 0 0 4px; font-size: 22px; }
    .meta { color: #6b7280; font-size: 12px; margin-bottom: 18px; }
    h2 { color: #0f766e; font-size: 15px; margin: 22px 0 8px; padding: 8px 12px; background: #f1f5f9; border-left: 4px solid #0f766e; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; }
    th { text-align: left; padding: 8px 10px; background: #f8fafc; border-bottom: 2px solid #e5e7eb; font-weight: 600; color: #374151; }
    td { padding: 7px 10px; border-bottom: 1px solid #f1f5f9; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .muted { color: #6b7280; font-size: 11px; }
    tr { break-inside: avoid; }
    @media print {
      .no-print { display: none; }
    }
    .toolbar { position: fixed; top: 10px; right: 10px; }
    .toolbar button { padding: 8px 14px; background: #0f766e; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; }
  </style>
`;

const openPrintWindow = (title: string, bodyHtml: string) => {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) {
    alert('No se pudo abrir la ventana de impresión. Permite ventanas emergentes.');
    return;
  }
  w.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title>${baseStyles}</head><body>
    <div class="toolbar no-print"><button onclick="window.print()">Imprimir / Guardar PDF</button></div>
    ${bodyHtml}
    <script>window.addEventListener('load', () => setTimeout(() => window.print(), 400));</script>
  </body></html>`);
  w.document.close();
};

export const generateConsolidatedPDF = (rows: ConsolidatedRow[], fechaStr: string) => {
  // Por sucursal: proveedor + insumo + unidad + solicitante
  const bySuc: Record<string, { supplier: string; item: string; unidad: string; cantidad: number; empleado: string }[]> = {};
  // Acumulado: proveedor -> (insumo|unidad) -> sucursal -> cantidad
  const acc: Record<string, Record<string, { item: string; unidad: string; porSuc: Record<string, number> }>> = {};
  rows.forEach((r) => {
    r.desglose.forEach((d) => {
      (bySuc[d.sucursal] ||= []).push({ supplier: r.supplierName, item: r.itemName, unidad: r.unidad, cantidad: Number(d.cantidad) || 0, empleado: d.empleado });
      const sup = (acc[r.supplierName] ||= {});
      const key = `${r.itemName}|${r.unidad}`;
      const e = (sup[key] ||= { item: r.itemName, unidad: r.unidad, porSuc: {} });
      e.porSuc[d.sucursal] = (e.porSuc[d.sucursal] || 0) + (Number(d.cantidad) || 0);
    });
  });
  const sucursales = Object.keys(bySuc).sort((a, b) => a.localeCompare(b));
  const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

  let html = `<h1>Pedido consolidado de insumos</h1>`;
  html += `<p class="meta">Fecha: ${escapeHtml(fechaStr)}</p>`;
  if (sucursales.length === 0) html += `<p class="muted">Sin líneas</p>`;

  sucursales.forEach((suc) => {
    const list = bySuc[suc].sort((a, b) => a.supplier.localeCompare(b.supplier) || a.item.localeCompare(b.item));
    html += `<h2>${escapeHtml(suc)}</h2><table><thead><tr>
      <th>Proveedor</th><th>Insumo</th><th class="right">Cantidad</th><th>Unidad</th><th>Solicitado por</th>
    </tr></thead><tbody>`;
    list.forEach((l) => {
      html += `<tr><td>${escapeHtml(l.supplier)}</td><td>${escapeHtml(l.item)}</td><td class="right bold">${fmt(l.cantidad)}</td><td>${escapeHtml(l.unidad)}</td><td class="muted">${escapeHtml(l.empleado)}</td></tr>`;
    });
    html += `</tbody></table>`;
  });

  const suppliers = Object.keys(acc).sort((a, b) => a.localeCompare(b));
  if (suppliers.length > 0) {
    html += `<h2>Acumulado por proveedor</h2>`;
    suppliers.forEach((sup) => {
      html += `<p class="bold" style="margin:14px 0 6px">${escapeHtml(sup)}</p><table><thead><tr><th>Insumo</th>`;
      sucursales.forEach((s) => { html += `<th class="right">${escapeHtml(s)}</th>`; });
      html += `<th class="right">Total</th><th>Unidad</th></tr></thead><tbody>`;
      Object.values(acc[sup]).sort((a, b) => a.item.localeCompare(b.item)).forEach((e) => {
        const total = Object.values(e.porSuc).reduce((x, y) => x + y, 0);
        html += `<tr><td>${escapeHtml(e.item)}</td>`;
        sucursales.forEach((s) => { html += `<td class="right">${e.porSuc[s] ? fmt(e.porSuc[s]) : '—'}</td>`; });
        html += `<td class="right bold">${fmt(total)}</td><td>${escapeHtml(e.unidad)}</td></tr>`;
      });
      html += `</tbody></table>`;
    });
  }

  openPrintWindow(`Consolidado ${fechaStr}`, html);
};

export const generateBreakdownPDF = (rows: ConsolidatedRow[], fechaStr: string) => {
  const bySucursal: Record<string, { itemName: string; unidad: string; cantidad: number; empleado: string }[]> = {};
  rows.forEach((row) => {
    row.desglose.forEach((d) => {
      if (!bySucursal[d.sucursal]) bySucursal[d.sucursal] = [];
      bySucursal[d.sucursal].push({
        itemName: row.itemName,
        unidad: row.unidad,
        cantidad: d.cantidad,
        empleado: d.empleado,
      });
    });
  });
  const sucursalNames = Object.keys(bySucursal).sort();

  let html = `<h1>Desglose de pedido por sucursal</h1>`;
  html += `<p class="meta">Fecha: ${escapeHtml(fechaStr)}</p>`;

  if (sucursalNames.length === 0) {
    html += `<p class="muted">Sin pedidos</p>`;
  }

  sucursalNames.forEach((suc) => {
    html += `<h2>${escapeHtml(suc)}</h2>`;
    html += `<table>
      <thead><tr>
        <th>Insumo</th><th class="right">Cantidad</th><th>Unidad</th><th>Solicitado por</th>
      </tr></thead><tbody>`;
    bySucursal[suc].forEach((row) => {
      html += `<tr>
        <td>${escapeHtml(row.itemName)}</td>
        <td class="right bold">${row.cantidad}</td>
        <td>${escapeHtml(row.unidad)}</td>
        <td class="muted">${escapeHtml(row.empleado)}</td>
      </tr>`;
    });
    html += `</tbody></table>`;
  });

  openPrintWindow(`Desglose ${fechaStr}`, html);
};
