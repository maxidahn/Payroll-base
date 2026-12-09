import { escapeHtml } from './escapeHtml';
import { printHtmlDocument } from './printHtmlDocument';
import { nombreEmpresa, logoClaroUrl, lugarYFecha } from '@/lib/empresa';

export interface RecommendationLetterData {
  nombreCompleto: string;
  puesto?: string | null;
  fechaCarta: string;
  fechaInicio: string;
  fechaFin?: string | null;
  texto: string;
  firmanteNombre: string;
  firmanteCargo?: string | null;
  firmaImagen?: string | null;
}

const fmt = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

export const buildRecommendationLetterHtml = (d: RecommendationLetterData) => {
  const periodo = `del ${fmt(d.fechaInicio)} ${d.fechaFin ? `al ${fmt(d.fechaFin)}` : 'a la fecha'}`;
  const parrafos = d.texto
    .split(/\n+/)
    .filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('');
  return `<!DOCTYPE html><html lang="es-MX"><head><meta charset="utf-8"><title>Carta de Recomendación - ${escapeHtml(d.nombreCompleto)}</title>
<style>
@page{size:letter;margin:2.5cm}
body{font-family:Georgia,'Times New Roman',serif;color:#222;font-size:12pt;line-height:1.6}
.logo{text-align:center;margin-bottom:24px}.logo img{height:70px}
.fecha{text-align:right;margin-bottom:32px}
h1{text-align:center;font-size:15pt;letter-spacing:2px;margin:0 0 28px}
p{text-align:justify;margin:0 0 14px}
.firma{margin-top:50px;text-align:center}
.linea{border-top:1px solid #333;width:260px;margin:0 auto 6px}
.small{font-size:10pt;color:#555}
</style></head><body>
<div class="logo">${logoClaroUrl() ? `<img src="${escapeHtml(logoClaroUrl()!)}" alt="${escapeHtml(nombreEmpresa())}">` : `<strong>${escapeHtml(nombreEmpresa())}</strong>`}</div>
<div class="fecha">${escapeHtml(lugarYFecha(fmt(d.fechaCarta)))}</div>
<h1>CARTA DE RECOMENDACIÓN</h1>
<p><strong>A quien corresponda:</strong></p>
<p>Por medio de la presente, en nombre de <strong>${escapeHtml(nombreEmpresa())}</strong>, hacemos constar que <strong>${escapeHtml(d.nombreCompleto)}</strong> colaboró con nosotros ${periodo}${d.puesto ? `, desempeñando el puesto de <strong>${escapeHtml(d.puesto)}</strong>` : ''}.</p>
${parrafos}
<p>Se extiende la presente a petición de la persona interesada, para los fines que a ella convengan.</p>
<p>Atentamente,</p>
<div class="firma">${d.firmaImagen && d.firmaImagen.startsWith('data:image/') ? `<img src="${d.firmaImagen}" alt="Firma" style="height:80px;display:block;margin:0 auto -6px">` : ''}<div class="linea"></div>
<strong>${escapeHtml(d.firmanteNombre)}</strong><br>
${d.firmanteCargo ? `<span class="small">${escapeHtml(d.firmanteCargo)}</span><br>` : ''}
<span class="small">${escapeHtml(nombreEmpresa())}</span></div>
</body></html>`;
};

export const printRecommendationLetter = (d: RecommendationLetterData) =>
  printHtmlDocument(buildRecommendationLetterHtml(d));

const toDataUrl = async (src: string) => {
  const blob = await (await fetch(src)).blob();
  return await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
};

export const buildRecommendationLetterPdfBlob = async (d: RecommendationLetterData): Promise<Blob> => {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const M = 25;
  let y = 20;
  const logo = logoClaroUrl();
  if (logo) { try { doc.addImage(await toDataUrl(logo), 'PNG', W / 2 - 15, y, 30, 18); } catch { /* sin logo */ } }
  else { doc.setFont('times', 'bold'); doc.setFontSize(14); doc.text(nombreEmpresa(), W / 2, y + 10, { align: 'center' }); }
  y += 28;
  doc.setFont('times', 'normal'); doc.setFontSize(12);
  doc.text(lugarYFecha(fmt(d.fechaCarta)), W - M, y, { align: 'right' });
  y += 16;
  doc.setFont('times', 'bold'); doc.setFontSize(15);
  doc.text('CARTA DE RECOMENDACIÓN', W / 2, y, { align: 'center' });
  y += 14;
  doc.setFontSize(12); doc.text('A quien corresponda:', M, y); y += 9;
  doc.setFont('times', 'normal');
  const periodo = `del ${fmt(d.fechaInicio)} ${d.fechaFin ? `al ${fmt(d.fechaFin)}` : 'a la fecha'}`;
  const paras = [
    `Por medio de la presente, en nombre de ${nombreEmpresa()}, hacemos constar que ${d.nombreCompleto} colaboró con nosotros ${periodo}${d.puesto ? `, desempeñando el puesto de ${d.puesto}` : ''}.`,
    ...d.texto.split(/\n+/).filter((p) => p.trim()),
    'Se extiende la presente a petición de la persona interesada, para los fines que a ella convengan.',
    'Atentamente,',
  ];
  for (const p of paras) {
    const lines = doc.splitTextToSize(p, W - M * 2);
    doc.text(lines, M, y, { align: 'justify', maxWidth: W - M * 2 });
    y += lines.length * 6 + 4;
  }
  y += 8;
  if (d.firmaImagen?.startsWith('data:image/')) { doc.addImage(d.firmaImagen, 'PNG', W / 2 - 30, y, 60, 24); }
  y += 26;
  doc.line(W / 2 - 40, y, W / 2 + 40, y); y += 6;
  doc.setFont('times', 'bold'); doc.text(d.firmanteNombre, W / 2, y, { align: 'center' }); y += 5;
  doc.setFont('times', 'normal'); doc.setFontSize(10);
  if (d.firmanteCargo) { doc.text(d.firmanteCargo, W / 2, y, { align: 'center' }); y += 5; }
  doc.text(nombreEmpresa(), W / 2, y, { align: 'center' });
  return doc.output('blob');
};

export const shareRecommendationLetterPdf = async (d: RecommendationLetterData) => {
  const blob = await buildRecommendationLetterPdfBlob(d);
  const name = `Carta-Recomendacion-${d.nombreCompleto.replace(/\s+/g, '-')}.pdf`;
  const file = new File([blob], name, { type: 'application/pdf' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'Carta de Recomendación' }); } catch { /* cancelado */ }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
