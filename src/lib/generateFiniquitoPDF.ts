import { nombreEmpresa, lugarYFecha } from '@/lib/empresa';
import { escapeHtml } from './escapeHtml';
import { printHtmlDocument } from './printHtmlDocument';
import { parseLocalDate } from '@/lib/localDate';

interface AdeudoItem {
  concepto: string;
  monto: number;
}

interface FiniquitoPDFData {
  employee: {
    nombre: string;
    apellido: string | null;
    fecha_ingreso: string;
    salario_mensual: number;
  };
  fechaFiniquito: Date;
  percepciones: {
    salarioDiario: number;
    diasProporcionales: number;
    salarioProporcional: number;
    bonosProporcionales: number;
    diasVacaciones: number;
    vacacionesMonto: number;
    primaVacacional: number;
    aguinaldoProporcional: number;
    total: number;
  };
  bonosDescripcion: string;
  bonosMensuales: number;
  adeudos?: number;
  adeudosDetalle?: AdeudoItem[];
  logoBase64?: string;
  tipo?: string;
  motivo?: string;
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

export const generateFiniquitoPDFHtml = (data: FiniquitoPDFData): string => {
  const fechaStr = data.fechaFiniquito.toLocaleDateString('es-MX', {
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
  const bonosDescripcionSafe = escapeHtml(data.bonosDescripcion);
  const esPrueba = data.tipo === 'periodo_prueba';
  const motivoSafe = escapeHtml(data.motivo || '');
  const amountWords = formatAmountInWords(data.percepciones.total);

  const logoHtml = data.logoBase64
    ? `<img src="${data.logoBase64}" alt="${escapeHtml(nombreEmpresa())}" style="height: 70px; margin-bottom: 10px;" />`
    : `<div style="font-size:20px;font-weight:700;letter-spacing:1px;">${escapeHtml(nombreEmpresa())}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${nombreCompleto} (Finiquito)</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: letter; margin: 15mm 20mm; }
    @page { @top-left { content: none; } @top-right { content: none; } @bottom-left { content: none; } @bottom-right { content: none; } }
    html, body { height: 100%; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a1a; padding: 20px 30px; line-height: 1.5; max-height: 100vh; overflow: hidden; }
    .logo-container { text-align: center; margin-bottom: 6px; }
    .date { text-align: right; margin-bottom: 16px; font-size: 13px; }
    h1 { text-align: center; font-size: 20px; margin-bottom: 16px; letter-spacing: 2px; border-bottom: 2px solid #8B4513; padding-bottom: 8px; color: #8B4513; }
    .info { margin-bottom: 14px; }
    .info p { margin-bottom: 4px; font-size: 13px; }
    .info strong { color: #333; }
    h2 { font-size: 14px; margin: 16px 0 8px; color: #8B4513; border-left: 4px solid #8B4513; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    table td { padding: 6px 10px; border-bottom: 1px solid #eee; font-size: 13px; }
    table td:last-child { text-align: right; font-weight: 600; }
    .total-row { background: #1a1a1a; color: white; font-weight: 700; }
    .total-row td { border-bottom: none; padding: 10px; font-size: 15px; }
    .neto { margin: 12px 0; font-size: 15px; font-weight: 700; }
    .legal-text { margin: 18px 0; font-size: 11px; line-height: 1.6; text-align: justify; color: #444; }
    .signature-section { margin-top: 40px; text-align: center; }
    .signature-title { font-size: 13px; font-weight: 700; margin-bottom: 40px; color: #8B4513; }
    .signature-line { width: 300px; border-top: 1px solid #333; margin: 0 auto; padding-top: 6px; font-size: 12px; color: #555; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  ${logoHtml ? `<div class="logo-container">${logoHtml}</div>` : ''}
  <p class="date">${escapeHtml(lugarYFecha(fechaStr))}.</p>

  <h1>RECIBO FINIQUITO</h1>
  ${esPrueba ? `<p style="text-align:center;font-weight:bold;margin-top:-6px">Finiquito por terminación de periodo de prueba (Art. 39-A LFT)</p>${motivoSafe ? `<p style="text-align:center">Motivo: ${motivoSafe}</p>` : ''}` : ''}

  <div class="info">
    <p><strong>NOMBRE:</strong> ${nombreCompleto}</p>
    <p><strong>FECHA DE INGRESO:</strong> ${fechaIngresoStr}</p>
    <p><strong>Sueldo Base:</strong> ${formatCurrency(data.employee.salario_mensual)} Mensual</p>
    ${data.bonosMensuales > 0 ? `<p><strong>Bonos:</strong> ${formatCurrency(data.bonosMensuales)} Mensual${data.bonosDescripcion ? `, ${bonosDescripcionSafe}` : ''}</p>` : ''}
  </div>

  <h2>PERCEPCIONES</h2>
  <table>
    <tr>
      <td>Salario proporcional (${data.percepciones.diasProporcionales} días)</td>
      <td>${formatCurrency(data.percepciones.salarioProporcional)}.-</td>
    </tr>
    ${data.percepciones.bonosProporcionales > 0 ? `
    <tr>
      <td>Proporcional bonos</td>
      <td>${formatCurrency(data.percepciones.bonosProporcionales)}.-</td>
    </tr>` : ''}
    <tr>
      <td>Vacaciones [${data.percepciones.diasVacaciones}]</td>
      <td>${formatCurrency(data.percepciones.vacacionesMonto)}.-</td>
    </tr>
    <tr>
      <td>Prima vacacional (25%)</td>
      <td>${formatCurrency(data.percepciones.primaVacacional)}.-</td>
    </tr>
    <tr>
      <td>Aguinaldo proporcional</td>
      <td>${formatCurrency(data.percepciones.aguinaldoProporcional)}.-</td>
    </tr>
    <tr class="total-row">
      <td>TOTAL PERCEPCIONES</td>
      <td>${formatCurrency(data.percepciones.salarioProporcional + (data.percepciones.bonosProporcionales || 0) + data.percepciones.vacacionesMonto + data.percepciones.primaVacacional + data.percepciones.aguinaldoProporcional)}.-</td>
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
    Recibí de <strong>Maximiliano Dahn</strong>, la cantidad de ${formatCurrency(data.percepciones.total)}.- (${amountWords}), por los conceptos arriba expresados y ${esPrueba ? `con motivo de la terminación de mi relación laboral al concluir el periodo de prueba, conforme al artículo 39-A de la Ley Federal del Trabajo, el día ${fechaStr}` : `con motivo de haber renunciado a mi trabajo el día ${fechaStr}`}. Manifiesto mi entera y absoluta conformidad con la cantidad total que recibo, la cual ampara el pago íntegro de las prestaciones que se me adeudaban y a las que tengo derecho a recibir derivado de la conclusión de mi relación laboral con efectos a la fecha antes mencionada. Reconozco y acepto que, durante el tiempo de prestación de mis servicios, fue mi único y exclusivo patrón, siempre recibí el pago de los salarios y prestaciones que me correspondieron y no sufrí accidente de trabajo o riesgo profesional alguno. Con base en lo anterior, sirve la presente para otorgar a <strong>${nombreCompleto}</strong> y sus partes relacionadas en México y el extranjero, el más amplio finiquito que en derecho proceda sin reservarme el ejercicio de cualquier acción, de cualquier naturaleza tanto en la República Mexicana como el extranjero.
  </div>

  <div class="signature-section">
    <p class="signature-title">RECIBÍ DE CONFORMIDAD</p>
    <div class="signature-line">${nombreCompleto}</div>
  </div>
</body>
</html>`;
};

export const printFiniquitoPDF = async (data: FiniquitoPDFData, logoUrl?: string, targetWindow?: Window | null) => {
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

  const html = generateFiniquitoPDFHtml({ ...data, logoBase64 });
  printHtmlDocument(html, targetWindow);
};
