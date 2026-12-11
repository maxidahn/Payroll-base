import { nombreEmpresa, razonSocialEmpresa } from '@/lib/empresa';
import { escapeHtml } from './escapeHtml';
import type { ContributionGroup } from './employerPaymentSplit';

interface PayrollReceiptEmployee {
  nombre: string;
  apellido?: string | null;
  puesto: string;
  rfc?: string | null;
  bono_puntualidad?: number | null;
  bono_productividad?: number | null;
  tipo_contratacion?: string | null;
}

interface NovedadDetail {
  concepto: string;
  monto: number;
  fecha: string;
}

interface PayrollReceiptItem {
  employee_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  periodo: string;
  salario_quincenal_calculado: number;
  bonos: number;
  descuentos: number;
  adelantos: number;
  total_pagar: number;
  employees: PayrollReceiptEmployee;
  [key: string]: any;
}

interface ExcludedBonuses {
  puntualidad: boolean;
  productividad: boolean;
  puntualidadPct?: number;
  productividadPct?: number;
  puntualidadComentario?: string;
  productividadComentario?: string;
}

interface ReceiptNovedades {
  advances: NovedadDetail[];
  deductions: NovedadDetail[];
  compensations?: NovedadDetail[];
}

interface AttendanceIncident {
  fecha: string;
  tipo: 'retardo' | 'inasistencia' | 'vacaciones';
  detalle?: string;
  montoDescontado?: number;
}

const formatCurrency = (value: number) =>
  `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

const formatDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const buildReceiptRow = (label: string, value: string, cls = '') =>
  `<div class="field ${cls}"><span class="label">${escapeHtml(label)}</span><span class="value">${escapeHtml(value)}</span></div>`;

const buildReceipt = (
  item: PayrollReceiptItem,
  calculatedTotal: number,
  excluded: ExcludedBonuses | undefined,
  isQ2: boolean,
  novedades: ReceiptNovedades | undefined,
  logoBase64?: string,
  incidents?: AttendanceIncident[],
  contributions?: ContributionGroup[],
): string => {
  const fechaPago = formatDate(item.fecha_fin);
  const logoHtml = logoBase64
    ? `<img src="${escapeHtml(logoBase64)}" alt="${escapeHtml(nombreEmpresa())}" style="height: 44px; margin-bottom: 6px;" />`
    : `<h1 style="font-size:22px;letter-spacing:2px;margin-bottom:6px;">${escapeHtml(nombreEmpresa().toUpperCase())}</h1>`;

  const base = Number(item.salario_quincenal_calculado) || 0;
  const bonos = Number(item.bonos) || 0;

  // Build percepciones rows
  let percepcionesHtml = buildReceiptRow('Salario quincenal:', formatCurrency(base));

  if (isQ2 && bonos > 0) {
    percepcionesHtml += buildReceiptRow('Bonos:', formatCurrency(bonos));
  }

  // Compensaciones extras (ej. Prima vacacional adelantada)
  if (novedades?.compensations && novedades.compensations.length > 0) {
    novedades.compensations.forEach(c => {
      const cleanLabel = c.concepto.replace(/^\[COMPENSACIÓN\]\s*/i, '').replace(/^\[VACACIONES\]\s*/i, '');
      percepcionesHtml += buildReceiptRow(`${cleanLabel}:`, `+ ${formatCurrency(c.monto)}`);
    });
  }

  // Build deductions section
  let deduccionesHtml = '';
  const deductionRows: string[] = [];

  // Novelty deductions with detail
  if (novedades) {
    novedades.deductions.forEach(d => {
      deductionRows.push(buildReceiptRow(`${d.concepto}:`, `- ${formatCurrency(d.monto)}`));
    });
    novedades.advances.forEach(a => {
      deductionRows.push(buildReceiptRow(`Adelanto – ${a.concepto}:`, `- ${formatCurrency(a.monto)}`));
    });
  } else {
    const descuentos = Number(item.descuentos) || 0;
    const adelantos = Number(item.adelantos) || 0;
    if (descuentos > 0) {
      deductionRows.push(buildReceiptRow('Descuentos:', `- ${formatCurrency(descuentos)}`));
    }
    if (adelantos > 0) {
      deductionRows.push(buildReceiptRow('Adelantos:', `- ${formatCurrency(adelantos)}`));
    }
  }

  // Excluded bonuses in Q2
  if (isQ2 && excluded) {
    const bPunt = Number(item.employees.bono_puntualidad) || 0;
    const bProd = Number(item.employees.bono_productividad) || 0;
    if (!excluded.puntualidad && bPunt > 0) {
      const pct = excluded.puntualidadPct ?? 100;
      const amount = Math.round((bPunt * pct) / 100);
      let label = `Bono puntualidad${pct < 100 ? ` (${pct}%)` : ''} – Falta injustificada registrada durante mes en curso`;
      if (excluded.puntualidadComentario) label += `. Obs: ${excluded.puntualidadComentario}`;
      deductionRows.push(buildReceiptRow(`${label}:`, `- ${formatCurrency(amount)}`, 'deduccion'));
    }
    if (!excluded.productividad && bProd > 0) {
      const pct = excluded.productividadPct ?? 100;
      const amount = Math.round((bProd * pct) / 100);
      let label = `Bono productividad${pct < 100 ? ` (${pct}%)` : ''} – Productividad no alcanzada`;
      if (excluded.productividadComentario) label += `. Obs: ${excluded.productividadComentario}`;
      deductionRows.push(buildReceiptRow(`${label}:`, `- ${formatCurrency(amount)}`, 'deduccion'));
    }
  }

  if (deductionRows.length > 0) {
    deduccionesHtml = `
      <div class="section">
        <div class="section-title">DEDUCCIONES</div>
        ${deductionRows.join('')}
      </div>
    `;
  }

  // Attendance incidents section
  let incidentsHtml = '';
  if (incidents && incidents.length > 0) {
    const incidentRows = incidents.map(i => {
      if (i.tipo === 'vacaciones') {
        return `<div class="field"><span class="label">Vacaciones – Día de vacaciones (sin descuento)</span><span class="value">${escapeHtml(i.fecha)}</span></div>`;
      }
      const label = i.tipo === 'retardo' ? 'Retardo' : 'Inasistencia';
      const detail = i.detalle ? ` – ${i.detalle}` : '';
      const montoStr = i.montoDescontado ? ` (- ${formatCurrency(i.montoDescontado)})` : '';
      return `<div class="field incident"><span class="label">${escapeHtml(label + detail + montoStr)}</span><span class="value">${escapeHtml(i.fecha)}</span></div>`;
    }).join('');
    incidentsHtml = `
      <div class="section">
        <div class="section-title incident-title">INCIDENCIAS DE ASISTENCIA</div>
        ${incidentRows}
      </div>
    `;
  }

  // Aportaciones patronales: informativas, pagadas por la empresa; no forman parte del neto.
  let contributionsHtml = '';
  if (isQ2 && contributions && contributions.length > 0) {
    const money2 = (n: number) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const rows = contributions.map(g =>
      buildReceiptRow(`${g.label}:`, money2(g.total))
      + g.lines.map(l => buildReceiptRow(`· ${l.concepto}`, money2(l.monto), 'aportacion-detalle')).join('')
    ).join('');
    contributionsHtml = `
      <div class="section aportaciones">
        <div class="section-title aportaciones-title">APORTACIONES PATRONALES · pagadas por la empresa, no modifican el neto</div>
        ${rows}
      </div>
    `;
  }

  return `
    <div class="receipt">
      <div class="header">
        ${logoHtml}
        <h2>RECIBO DE PAGO DE NÓMINA</h2>
        <p class="legal">Conforme a los artículos 101, 132 y 804 de la Ley Federal del Trabajo</p>
      </div>

      <div class="section">
        <div class="section-title">DATOS DEL TRABAJADOR</div>
        ${buildReceiptRow('Nombre completo:', escapeHtml(`${item.employees.nombre} ${item.employees.apellido || ''}`))}
        ${item.employees.tipo_contratacion === 'temporal' ? `
          <div style="margin: 4px 0 8px 0; padding: 4px 8px; background: #fff7ed; border-left: 3px solid #f59e0b; font-size: 11px; font-weight: 600; color: #92400e; display: inline-block;">
            ASISTENCIA TEMPORAL
          </div>
        ` : ''}
        ${buildReceiptRow('RFC:', escapeHtml(item.employees.rfc || '—'))}
        ${buildReceiptRow('Puesto:', escapeHtml(item.employees.puesto))}
      </div>

      <div class="section">
        <div class="section-title">PERIODO DE PAGO</div>
        ${buildReceiptRow('Quincena del:', formatDate(item.fecha_inicio))}
        ${buildReceiptRow('al:', formatDate(item.fecha_fin))}
        ${buildReceiptRow('Fecha de pago:', fechaPago)}
      </div>

      <div class="section">
        <div class="section-title">PERCEPCIONES</div>
        ${percepcionesHtml}
      </div>

      ${deduccionesHtml}

      ${incidentsHtml}

      <div class="section">
        <div class="field total">
          <span class="label">NETO A PAGAR:</span>
          <span class="value">${formatCurrency(calculatedTotal)}</span>
        </div>
      </div>

      ${contributionsHtml}

      <div class="declaration">
        Declaro bajo protesta de decir verdad que he recibido de <strong>${escapeHtml(razonSocialEmpresa())}</strong> la cantidad señalada como pago total de mi salario, sin que me adeude cantidad alguna por ningún concepto.
      </div>

      <div class="signature">
        <div class="signature-line"></div>
        <p>Nombre y firma del trabajador:</p>
      </div>

      <div class="footer-line">
        <span>Art. 132 fracción VII – LFT</span>
        <span class="brand">${escapeHtml(nombreEmpresa())} – Recibo de Nómina</span>
      </div>
    </div>
  `;
};

export const printPayrollReceipts = async (
  items: PayrollReceiptItem[],
  getCalculatedTotal: (item: PayrollReceiptItem) => number,
  periodLabel: string,
  logoUrl?: string,
  excludedBonusesMap?: Record<string, ExcludedBonuses>,
  novedadesMap?: Record<string, ReceiptNovedades>,
  incidentsMap?: Record<string, AttendanceIncident[]>,
  previewOnly?: boolean,
  contributionsMap?: Record<string, ContributionGroup[]>,
) => {
  if (items.length === 0) return;

  let logoBase64: string | undefined;
  if (logoUrl) {
    try {
      const response = await fetch(logoUrl);
      const blob = await response.blob();
      logoBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    } catch { /* fallback to text */ }
  }

  const receiptHtmls = items.map((item) => {
    const q = item.periodo?.split('-Q')[1];
    const isQ2 = q === '2';
    const excluded = excludedBonusesMap?.[item.employee_id];
    const novedades = novedadesMap?.[item.employee_id];
    const incidents = incidentsMap?.[item.employee_id];
    return buildReceipt(item, getCalculatedTotal(item), excluded, isQ2, novedades, logoBase64, incidents, contributionsMap?.[item.employee_id]);
  });
  
  let pages = '';
  for (let i = 0; i < receiptHtmls.length; i += 2) {
    const first = receiptHtmls[i];
    const second = receiptHtmls[i + 1] || '<div class="receipt empty"></div>';
    const isLast = i + 2 >= receiptHtmls.length;
    pages += `
      <div class="page${isLast ? '' : ' page-break'}">
        ${first}
        <div class="cut-line">✂</div>
        ${second}
      </div>
    `;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title> </title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page { size: letter landscape; margin: 8mm 10mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a1a; }

          .page {
            width: 100%;
            height: 100vh;
            display: flex;
            flex-direction: row;
          }
          .page-break { page-break-after: always; }

          .cut-line {
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 20px;
            color: #aaa;
            font-size: 12px;
            border-left: 1px dashed #bbb;
            border-right: 1px dashed #bbb;
            writing-mode: vertical-rl;
            letter-spacing: 4px;
          }

          .receipt {
            flex: 1;
            padding: 12px 20px 8px;
            display: flex;
            flex-direction: column;
            overflow: hidden;
          }
          .receipt.empty { visibility: hidden; }

          .header {
            text-align: center;
            margin-bottom: 10px;
            border-bottom: 2px solid #8B4513;
            padding-bottom: 6px;
            flex-shrink: 0;
          }
          .header h2 {
            font-size: 13px;
            font-weight: 600;
            margin-bottom: 2px;
          }
          .header .legal {
            font-size: 9px;
            color: #666;
            font-style: italic;
          }

          .section {
            margin-bottom: 8px;
          }
          .section-title {
            font-size: 10px;
            font-weight: 700;
            background: #f5f0eb;
            padding: 4px 10px;
            margin-bottom: 4px;
            border-left: 3px solid #8B4513;
            color: #5a3a1a;
            letter-spacing: 1px;
          }

          .field {
            display: flex;
            justify-content: space-between;
            padding: 3px 10px;
            border-bottom: 1px solid #eee;
          }
          .field:last-child { border-bottom: none; }
          .field .label { color: #555; font-size: 11px; }
          .field .value { font-weight: 600; font-size: 11px; }
          .field.deduccion .label { color: #b45309; font-style: italic; font-size: 9px; white-space: normal; line-height: 1.3; }
          .field.deduccion .value { color: #b45309; font-size: 10px; flex-shrink: 0; }

          .section-title.aportaciones-title { border-left-color: #6b7280; color: #4b5563; background: #f3f4f6; font-size: 8px; }
          .field.aportacion-detalle .label, .field.aportacion-detalle .value { color: #777; font-size: 9px; font-weight: 400; }
          .section-title.incident-title { border-left-color: #dc2626; color: #dc2626; background: #fef2f2; }
          .field.incident .label { color: #dc2626; font-size: 10px; font-weight: 600; }
          .field.incident .value { color: #dc2626; font-size: 10px; }

          .field.total {
            background: #1a1a1a;
            color: white;
            margin-top: 6px;
            padding: 8px 10px;
            border-radius: 3px;
          }
          .field.total .label { color: #ccc; font-size: 13px; font-weight: 700; }
          .field.total .value { font-size: 16px; color: white; }

          .declaration {
            margin: 8px 0;
            font-size: 9px;
            line-height: 1.5;
            color: #444;
            text-align: justify;
          }

          .signature {
            margin-top: auto;
            width: 200px;
            padding-top: 8px;
          }
          .signature-line {
            border-top: 1px solid #333;
            margin-bottom: 3px;
          }
          .signature p {
            font-size: 9px;
            color: #666;
          }

          .footer-line {
            display: flex;
            justify-content: space-between;
            font-size: 8px;
            color: #999;
            padding-top: 4px;
            flex-shrink: 0;
          }
          .footer-line .brand {
            font-weight: 600;
            color: #8B4513;
          }

          @media print {
            body { padding: 0; }
            .page { height: 100vh; }
          }
        </style>
      </head>
      <body>${pages}</body>
    </html>
  `;

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.onload = () => {
    if (!previewOnly) {
      printWindow.print();
    }
  };
};
