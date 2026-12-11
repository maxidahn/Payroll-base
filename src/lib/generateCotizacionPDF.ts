import type jsPDF from 'jspdf';
import { formatMXN } from './cotizacionUtils';
import { contactoEmpresa, logoClaroUrl, nombreEmpresa } from '@/lib/empresa';
import { cotizacionSellos, cotizacionTitulo, formatHora12, isPedidoPorEncargo, type EstadoCotizacion } from './cotizacionEvento';

export interface CotizacionPDFData {
  folio: string;
  fecha_emision: string; // ISO yyyy-mm-dd
  fecha_evento?: string | null;
  hora_evento?: string | null;
  num_pax: number;
  sucursal: string;
  tipo_evento?: string | null;
  estado?: EstadoCotizacion;
  cliente: {
    empresa: string;
    contacto_nombre: string;
    contacto_email: string;
    contacto_telefono?: string | null;
  };
  items: Array<{
    nombre_producto: string;
    precio_unitario: number;
    cantidad: number;
    dia?: number | null;
  }>;
  subtotal: number;
  descuento_porcentaje: number;
  monto_descuento: number;
  iva_porcentaje: number;
  monto_iva: number;
  cargo_servicio: number;
  total: number;
  notas_cliente?: string | null;
}

const drawDraftOverlay = (doc: jsPDF, banner: boolean) => {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    // Banda informativa bajo el encabezado
    if (banner) {
      doc.setFillColor(254, 243, 199); // amber-100
      doc.rect(0, 0, pageW, 8, 'F');
      doc.setTextColor(146, 64, 14); // amber-800
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('DOCUMENTO PROVISIONAL — PENDIENTE DE ENVÍO AL CLIENTE', pageW / 2, 5.5, { align: 'center' });
    }
    // Marca de agua diagonal
    doc.setTextColor(215, 215, 215);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(72);
    doc.text('BORRADOR — NO ENVIADO', pageW / 2, pageH / 2, { align: 'center', angle: 30 });
  }
};

const formatFecha = (iso: string) => {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
};

const loadLogoDataUrl = async (): Promise<string | null> => {
  const logo = logoClaroUrl();
  if (!logo) return null;
  try {
    const res = await fetch(logo);
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result as string);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

export const generateCotizacionPDF = async (data: CotizacionPDFData): Promise<Blob> => {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 15;

  // Logo
  const logoData = await loadLogoDataUrl();
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', margin, 12, 35, 14);
    } catch { /* ignore */ }
  } else {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(30);
    doc.text(nombreEmpresa(), margin, 20);
    doc.setFont('helvetica', 'normal');
  }

  // Folio + fecha (derecha)
  doc.setFontSize(10);
  doc.setTextColor(80);
  doc.text(`Folio: ${data.folio}`, pageW - margin, 16, { align: 'right' });
  doc.text(`Fecha: ${formatFecha(data.fecha_emision)}`, pageW - margin, 22, { align: 'right' });

  // Título
  doc.setTextColor(30);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  const titulo = cotizacionTitulo(data.tipo_evento, data.num_pax);
  doc.text(titulo, margin, 38);

  // Datos contacto
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(60);
  let y = 46;
  const pedidoEncargo = isPedidoPorEncargo(data.tipo_evento);
  doc.text(`Cliente: ${data.cliente.empresa}`, margin, y); y += 5;
  if (pedidoEncargo) {
    doc.text(`Celular: ${data.cliente.contacto_telefono || '—'}`, margin, y); y += 5;
  } else {
    doc.text(`Contacto: ${data.cliente.contacto_nombre}`, margin, y); y += 5;
    doc.text(`Email: ${data.cliente.contacto_email}`, margin, y); y += 5;
  }
  if (data.fecha_evento) { doc.text(`${pedidoEncargo ? 'Fecha del pedido' : 'Fecha del evento'}: ${formatFecha(data.fecha_evento)}`, margin, y); y += 5; }
  if (data.hora_evento) { doc.text(`Hora: ${formatHora12(data.hora_evento)}`, margin, y); y += 5; }
  doc.text(`Sucursal: ${data.sucursal}`, margin, y); y += 7;

  // Intro
  doc.setTextColor(40);
  doc.setFontSize(9);
  const intro = `El motivo del presente es hacerle llegar la cotización solicitada a ${nombreEmpresa()}, donde podrá encontrar el detalle del servicio solicitado.`;
  const lines = doc.splitTextToSize(intro, pageW - margin * 2);
  doc.text(lines, margin, y);
  y += lines.length * 4 + 4;

  // Tabla
  const multiDay = data.items.some((it) => it.dia != null);
  const body: any[] = [];
  data.items.forEach((it, idx) => {
    const row = [it.nombre_producto, String(it.cantidad), formatMXN(it.precio_unitario), formatMXN(it.precio_unitario * it.cantidad)];
    body.push(multiDay ? [`Día ${it.dia ?? 1}`, ...row] : row);
    const next = data.items[idx + 1];
    if (multiDay && (!next || next.dia !== it.dia)) {
      const sub = data.items.filter((x) => x.dia === it.dia).reduce((a, x) => a + x.precio_unitario * x.cantidad, 0);
      body.push([{ content: `Subtotal Día ${it.dia ?? 1}`, colSpan: 4, styles: { halign: 'right', fontStyle: 'bold', fillColor: [226, 232, 240] } },
        { content: formatMXN(sub), styles: { halign: 'right', fontStyle: 'bold', fillColor: [226, 232, 240] } }]);
    }
  });
  const off = multiDay ? 1 : 0;
  autoTable(doc, {
    startY: y,
    head: [multiDay ? ['Día', 'Alimento', 'Cantidad', 'Precio unit.', 'Subtotal'] : ['Alimento', 'Cantidad', 'Precio unit.', 'Subtotal']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [71, 85, 105], textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: 40 },
    alternateRowStyles: { fillColor: [241, 245, 249] },
    columnStyles: {
      ...(multiDay ? { 0: { cellWidth: 18 } } : {}),
      [off]: { cellWidth: 'auto' },
      [off + 1]: { cellWidth: 22, halign: 'center' },
      [off + 2]: { cellWidth: 32, halign: 'right' },
      [off + 3]: { cellWidth: 32, halign: 'right' },
    },
    margin: { left: margin, right: margin },
  });

  let cursorY = (doc as any).lastAutoTable.finalY + 6;

  // Totales (derecha)
  const totalsX = pageW - margin - 70;
  const valuesX = pageW - margin;
  const linePairs: Array<[string, string, boolean?]> = [
    ['Subtotal:', formatMXN(data.subtotal), true],
    ...(data.monto_descuento > 0
      ? [[data.descuento_porcentaje > 0 ? `Descuento ${data.descuento_porcentaje}%:` : 'Descuento fijo:', `-${formatMXN(data.monto_descuento)}`] as [string, string]]
      : []),
    ...((data.iva_porcentaje > 0 && data.monto_iva > 0)
      ? [[`IVA ${data.iva_porcentaje}%:`, formatMXN(data.monto_iva)] as [string, string]]
      : []),
    ['Servicio y Presentación:', formatMXN(data.cargo_servicio)],
  ];

  doc.setFontSize(10);
  doc.setTextColor(40);
  for (const [label, value, highlight] of linePairs) {
    if (highlight) {
      doc.setFillColor(241, 245, 249);
      doc.rect(totalsX - 2, cursorY - 4, 72, 6, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.text(label, totalsX, cursorY);
    doc.text(value, valuesX, cursorY, { align: 'right' });
    cursorY += 6;
  }

  // TOTAL
  doc.setFillColor(71, 85, 105);
  doc.rect(totalsX - 2, cursorY - 4, 72, 8, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TOTAL:', totalsX, cursorY + 1);
  doc.text(formatMXN(data.total), valuesX, cursorY + 1, { align: 'right' });
  cursorY += 14;

  doc.setTextColor(40);
  doc.setFont('helvetica', 'normal');

  // Observaciones
  if (data.notas_cliente?.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Observaciones', margin, cursorY);
    cursorY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const notas = doc.splitTextToSize(data.notas_cliente, pageW - margin * 2);
    doc.text(notas, margin, cursorY);
    cursorY += notas.length * 4 + 4;
  }

  // Condiciones (al pie)
  const pageH = doc.internal.pageSize.getHeight();
  const condY = Math.max(cursorY + 4, pageH - 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Condiciones de pago', margin, condY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(80);
  const cond = [
    '• Se deberá abonar con un máximo de 5 días luego de la fecha del servicio.',
    '• Los precios son en moneda nacional MXN.',
    '• Se abona por Tarjeta de Crédito / Transferencia bancaria.',
    '• Se requiere CSF para facturar el servicio.',
  ];
  cond.forEach((c, i) => doc.text(c, margin, condY + 5 + i * 4));
  const contacto = contactoEmpresa();
  if (contacto) doc.text(contacto, pageW / 2, condY + 5 + cond.length * 4 + 4, { align: 'center' });

  const sellos = cotizacionSellos(data.estado, data.tipo_evento);
  if (sellos.marcaAgua) drawDraftOverlay(doc, sellos.banner);

  return doc.output('blob');
};

export const downloadCotizacionPDF = async (data: CotizacionPDFData) => {
  const blob = await generateCotizacionPDF(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.folio}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const previewCotizacionPDF = async (data: CotizacionPDFData) => {
  const win = window.open('about:blank', '_blank');
  if (win) {
    try {
      win.document.write(`<!doctype html><html><head><title>${data.folio}</title><style>html,body{margin:0;height:100%;background:#525659;font-family:system-ui;color:#fff}.l{display:flex;align-items:center;justify-content:center;height:100%;font-size:14px}</style></head><body><div class="l">Generando PDF...</div></body></html>`);
      win.document.close();
    } catch { /* ignore */ }
  }
  try {
    const blob = await generateCotizacionPDF(data);
    const url = URL.createObjectURL(blob);
    if (win && !win.closed) {
      win.location.replace(url);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.folio}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    if (win && !win.closed) {
      try {
        win.document.open();
        win.document.write(`<!doctype html><html><head><title>Error al generar PDF</title><style>body{margin:0;height:100vh;display:grid;place-items:center;background:#525659;color:#fff;font-family:system-ui}.c{max-width:420px;text-align:center;line-height:1.5}</style></head><body><div class="c"><strong>No se pudo generar la vista previa.</strong><br/>Cierra esta pestaña e inténtalo de nuevo.</div></body></html>`);
        win.document.close();
      } catch { /* ignore */ }
    }
    throw err;
  }
};

export const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve) => {
    const r = new FileReader();
    r.onloadend = () => {
      const result = r.result as string;
      resolve(result.split(',')[1] || '');
    };
    r.readAsDataURL(blob);
  });
