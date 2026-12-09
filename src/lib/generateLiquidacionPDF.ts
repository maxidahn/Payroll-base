import { nombreEmpresa, lugarYFecha } from '@/lib/empresa';
import { escapeHtml } from './escapeHtml';
import { printHtmlDocument } from './printHtmlDocument';
import { parseLocalDate } from '@/lib/localDate';

interface AdeudoItem {
  concepto: string;
  monto: number;
}

interface LiquidacionPDFData {
  employee: {
    nombre: string;
    apellido: string | null;
    fecha_ingreso: string;
    salario_mensual: number;
  };
  fechaLiquidacion: Date;
  yearsOfService: number;
  percepciones: {
    salarioDiario: number;
    diasProporcionales: number;
    salarioProporcional: number;
    diasVacaciones: number;
    vacacionesMonto: number;
    primaVacacional?: number;
    aguinaldoProporcional: number;
    indemnizacion3Meses: number;
    primaAntiguedad: number;
    total: number;
  };
  comentarios: string;
  adeudos?: number;
  adeudosDetalle?: AdeudoItem[];
  logoBase64?: string;
}

const formatCurrency = (value: number) =>
  `$${value.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const numberToWords = (num: number): string => {
  const units = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
  const teens = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
  const tens = ['', 'diez', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const hundreds = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

  if (num === 0) return 'cero';
  if (num === 100) return 'cien';

  let result = '';

  if (num >= 1000000) {
    const millions = Math.floor(num / 1000000);
    if (millions === 1) {
      result += 'un millón ';
    } else {
      result += numberToWords(millions) + ' millones ';
    }
    num %= 1000000;
  }

  if (num >= 1000) {
    const thousands = Math.floor(num / 1000);
    if (thousands === 1) {
      result += 'mil ';
    } else {
      result += numberToWords(thousands) + ' mil ';
    }
    num %= 1000;
  }

  if (num >= 100) {
    result += hundreds[Math.floor(num / 100)] + ' ';
    num %= 100;
  }

  if (num >= 20) {
    const t = Math.floor(num / 10);
    const u = num % 10;
    if (t === 2 && u > 0) {
      result += 'veinti' + units[u];
    } else {
      result += tens[t];
      if (u > 0) result += ' y ' + units[u];
    }
  } else if (num >= 10) {
    result += teens[num - 10];
  } else if (num > 0) {
    result += units[num];
  }

  return result.trim();
};

const formatAmountInWords = (amount: number): string => {
  const intPart = Math.floor(amount);
  const words = numberToWords(intPart);
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return `${capitalized} pesos 00/100 M.N.`;
};

export const generateLiquidacionPDFHtml = (data: LiquidacionPDFData): string => {
  const fechaStr = data.fechaLiquidacion.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const fechaIngresoStr = parseLocalDate(data.employee.fecha_ingreso).toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const nombreCompleto = escapeHtml(`${data.employee.nombre} ${data.employee.apellido || ''}`.trim());
  const amountWords = formatAmountInWords(data.percepciones.total);

  const logoHtml = data.logoBase64
    ? `<img src="${data.logoBase64}" alt="${escapeHtml(nombreEmpresa())}" style="height: 60px; margin-bottom: 6px;" />`
    : `<div style="font-size:20px;font-weight:700;letter-spacing:1px;">${escapeHtml(nombreEmpresa())}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>[Liquidación] ${nombreCompleto}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: letter; margin: 15mm 20mm; }
    @page { @top-left { content: none; } @top-right { content: none; } @bottom-left { content: none; } @bottom-right { content: none; } }
    html, body { height: 100%; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a1a; padding: 20px 30px; line-height: 1.5; max-height: 100vh; overflow: hidden; }
    .logo-container { text-align: center; margin-bottom: 6px; }
    .date { text-align: right; margin-bottom: 14px; font-size: 13px; }
    h1 { text-align: center; font-size: 20px; margin-bottom: 14px; letter-spacing: 2px; border-bottom: 2px solid #b91c1c; padding-bottom: 8px; color: #b91c1c; }
    .info { margin-bottom: 12px; }
    .info p { margin-bottom: 4px; font-size: 13px; }
    .info strong { color: #333; }
    h2 { font-size: 14px; margin: 14px 0 8px; color: #b91c1c; border-left: 4px solid #b91c1c; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    table td { padding: 5px 10px; border-bottom: 1px solid #eee; font-size: 13px; }
    table td:last-child { text-align: right; font-weight: 600; }
    .total-row { background: #1a1a1a; color: white; font-weight: 700; }
    .total-row td { border-bottom: none; padding: 10px; font-size: 15px; }
    .neto { margin: 10px 0; font-size: 15px; font-weight: 700; }
    .legal-text { margin: 14px 0; font-size: 10px; line-height: 1.5; text-align: justify; color: #444; }
    .signature-section { margin-top: 30px; display: flex; justify-content: space-between; }
    .signature-block { width: 220px; text-align: center; }
    .signature-title { font-size: 12px; font-weight: 700; margin-bottom: 8px; color: #b91c1c; }
    .signature-line { border-top: 1px solid #333; padding-top: 6px; font-size: 11px; color: #555; margin-top: 40px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  ${logoHtml ? `<div class="logo-container">${logoHtml}</div>` : ''}
  <p class="date">${escapeHtml(lugarYFecha(fechaStr))}.</p>

  <h1>LIQUIDACIÓN POR DESVINCULACIÓN</h1>

  <div class="info">
    <p><strong>NOMBRE:</strong> ${nombreCompleto}</p>
    <p><strong>FECHA DE INGRESO:</strong> ${fechaIngresoStr}</p>
    <p><strong>ANTIGÜEDAD:</strong> ${data.yearsOfService} año${data.yearsOfService !== 1 ? 's' : ''}</p>
    <p><strong>Sueldo Base:</strong> ${formatCurrency(data.employee.salario_mensual)} Mensual</p>
  </div>

  <h2>PERCEPCIONES</h2>
  <table>
    <tr>
      <td>Salario proporcional (${data.percepciones.diasProporcionales} días)</td>
      <td>${formatCurrency(data.percepciones.salarioProporcional)}.-</td>
    </tr>
    ${data.percepciones.diasVacaciones > 0 ? `
    <tr>
      <td>Vacaciones pendientes (${data.percepciones.diasVacaciones} días)</td>
      <td>${formatCurrency(data.percepciones.vacacionesMonto)}.-</td>
    </tr>` : ''}
    ${(data.percepciones.primaVacacional || 0) > 0 ? `
    <tr>
      <td>Prima vacacional (25% + adeudos)</td>
      <td>${formatCurrency(data.percepciones.primaVacacional || 0)}.-</td>
    </tr>` : ''}
    <tr>
      <td>Aguinaldo proporcional</td>
      <td>${formatCurrency(data.percepciones.aguinaldoProporcional)}.-</td>
    </tr>
  </table>

  <h2>INDEMNIZACIÓN (Art. 48 y 162 LFT)</h2>
  <table>
    <tr>
      <td>Indemnización constitucional (3 meses de salario)</td>
      <td>${formatCurrency(data.percepciones.indemnizacion3Meses)}.-</td>
    </tr>
    <tr>
      <td>Prima de antigüedad (12 días/año, tope 2x SMG)</td>
      <td>${formatCurrency(data.percepciones.primaAntiguedad)}.-</td>
    </tr>
    <tr class="total-row">
      <td>TOTAL PERCEPCIONES</td>
      <td>${formatCurrency(data.percepciones.salarioProporcional + (data.percepciones.vacacionesMonto || 0) + (data.percepciones.primaVacacional || 0) + data.percepciones.aguinaldoProporcional + data.percepciones.indemnizacion3Meses + data.percepciones.primaAntiguedad)}.-</td>
    </tr>
  </table>

  ${(data.adeudos && data.adeudos > 0) ? `
  <h2>DEDUCCIONES / ADEUDOS</h2>
  <table>
    ${(data.adeudosDetalle || []).map(a => `
    <tr>
      <td>${escapeHtml(a.concepto)}</td>
      <td style="color: #b91c1c;">-${formatCurrency(a.monto)}.-</td>
    </tr>`).join('')}
    <tr class="total-row" style="background: #b91c1c;">
      <td>TOTAL ADEUDOS</td>
      <td>-${formatCurrency(data.adeudos)}.-</td>
    </tr>
  </table>
  ` : ''}

  <p class="neto">Neto a recibir: ${formatCurrency(data.percepciones.total)}.-</p>

  <div class="legal-text">
    Recibí de <strong>Maximiliano Dahn</strong>, la cantidad de ${formatCurrency(data.percepciones.total)}.- (${amountWords}), por los conceptos arriba expresados y con motivo de la terminación de mi relación laboral por desvinculación con efectos al día ${fechaStr}. Manifiesto mi entera y absoluta conformidad con la cantidad total que recibo, la cual ampara el pago íntegro del salario proporcional, aguinaldo proporcional, vacaciones pendientes, indemnización constitucional de tres meses de salario conforme al Artículo 48 de la Ley Federal del Trabajo, y prima de antigüedad conforme al Artículo 162 de la misma ley. Reconozco que durante el tiempo de prestación de mis servicios siempre recibí el pago de los salarios y prestaciones que me correspondieron. Con base en lo anterior, otorgo el más amplio finiquito que en derecho proceda sin reservarme el ejercicio de cualquier acción.
    ${data.comentarios ? `<br><br><strong>Observaciones:</strong> ${data.comentarios}` : ''}
  </div>

  <div class="signature-section">
    <div class="signature-block">
      <div class="signature-line">Firma del trabajador</div>
    </div>
    <div class="signature-block">
      <div class="signature-line">Firma de la empresa</div>
    </div>
  </div>
</body>
</html>`;
};

export const printLiquidacionPDF = async (data: LiquidacionPDFData, logoUrl?: string, targetWindow?: Window | null) => {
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
    } catch { /* fallback */ }
  }

  const html = generateLiquidacionPDFHtml({ ...data, logoBase64 });
  printHtmlDocument(html, targetWindow);
};
