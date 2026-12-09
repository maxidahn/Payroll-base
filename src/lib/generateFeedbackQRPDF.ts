import { nombreEmpresa, sitioPublico } from '@/lib/empresa';
import type jsPDF from 'jspdf';

export interface FeedbackSignData {
  sucursalNombre: string;
  feedbackUrl: string;
}

const escapeText = (t: string) => t.replace(/[\r\n\t]+/g, ' ').trim();

/**
 * Dibuja un letrero dentro de un rectángulo (x, y, w, h).
 * Diseñado para que quepan 2 letreros lado a lado en una hoja apaisada Letter.
 */
const drawSign = (
  doc: jsPDF,
  qrDataUrl: string,
  sucursalNombre: string,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  // Fondo crema
  doc.setFillColor(250, 248, 243);
  doc.rect(x, y, w, h, 'F');

  // Bordes decorativos
  doc.setDrawColor(36, 163, 109);
  doc.setLineWidth(1.2);
  doc.rect(x + 5, y + 5, w - 10, h - 10);
  doc.setLineWidth(0.25);
  doc.rect(x + 7.5, y + 7.5, w - 15, h - 15);

  const cx = x + w / 2;

  // Marca
  doc.setTextColor(36, 163, 109);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(nombreEmpresa().toUpperCase(), cx, y + 18, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(120, 110, 90);
  doc.text(escapeText(sucursalNombre).toUpperCase(), cx, y + 24, { align: 'center' });

  // Título
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(40, 40, 35);
  doc.text('¿Cómo te', cx, y + 42, { align: 'center' });
  doc.text('atendimos hoy?', cx, y + 54, { align: 'center' });

  // Subtítulo
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(80, 75, 65);
  const subt = doc.splitTextToSize(
    'Queremos seguir aprendiendo para darte el mejor servicio. Envíanos tu comentario: lo leemos personalmente para seguir mejorando.',
    w - 30,
  );
  doc.text(subt, cx, y + 64, { align: 'center' });

  // QR
  const qrSize = 70;
  const qrX = cx - qrSize / 2;
  const qrY = y + 86;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 3, 3, 'F');
  doc.setDrawColor(36, 163, 109);
  doc.setLineWidth(0.7);
  doc.roundedRect(qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 3, 3, 'S');
  doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

  // Instrucción
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(36, 163, 109);
  doc.text('Escanea con la cámara de tu celular', cx, qrY + qrSize + 12, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 110, 90);
  doc.text('Tu opinión llega directo a los dueños · Toma menos de un minuto', cx, qrY + qrSize + 18, {
    align: 'center',
  });

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(150, 140, 120);
  if (sitioPublico()) doc.text(sitioPublico(), cx, y + h - 8, { align: 'center' });
};

export const generateFeedbackSignPDF = async ({ sucursalNombre, feedbackUrl }: FeedbackSignData) => {
  // Hoja apaisada Letter (279.4 x 215.9 mm)
  const [{ default: JsPDF }, { default: QRCode }] = await Promise.all([import('jspdf'), import('qrcode')]);
  const doc = new JsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const qrDataUrl = await QRCode.toDataURL(feedbackUrl, {
    errorCorrectionLevel: 'H',
    margin: 1,
    width: 600,
    color: { dark: '#1a3c2a', light: '#faf8f3' },
  });

  const halfW = pageW / 2;

  // Letrero izquierdo
  drawSign(doc, qrDataUrl, sucursalNombre, 0, 0, halfW, pageH);
  // Letrero derecho (idéntico, para cortar a la mitad)
  drawSign(doc, qrDataUrl, sucursalNombre, halfW, 0, halfW, pageH);

  // Línea guía de corte
  doc.setDrawColor(180, 175, 165);
  doc.setLineDashPattern([2, 2], 0);
  doc.setLineWidth(0.2);
  doc.line(halfW, 4, halfW, pageH - 4);
  doc.setLineDashPattern([], 0);

  doc.save(`letrero-feedback-${escapeText(sucursalNombre).toLowerCase().replace(/\s+/g, '-')}.pdf`);
};
