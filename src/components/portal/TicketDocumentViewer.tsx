import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, ExternalLink, ZoomIn, ZoomOut, ChevronDown, ChevronUp } from 'lucide-react';

/** URLs are supplied by the caller: private receipts retain their signed access. */
export default function TicketDocumentViewer({ src, pdf = false }: { src: string; pdf?: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(true);
  return <section aria-label="Documento original del ticket" className="min-w-0 overflow-hidden rounded-lg border border-border bg-muted/30">
    <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border bg-background px-3">
      <span className="flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4 text-primary" />Original</span>
      <div className="flex items-center gap-1">
        {!pdf && <>
          <Button type="button" variant="ghost" size="icon" title="Reducir zoom" aria-label="Reducir zoom" disabled={zoom === 1} onClick={() => setZoom((v) => Math.max(1, v - 0.5))}><ZoomOut className="h-4 w-4" /></Button>
          <span className="w-10 text-center text-xs tabular-nums">{zoom * 100}%</span>
          <Button type="button" variant="ghost" size="icon" title="Ampliar zoom" aria-label="Ampliar zoom" disabled={zoom === 3} onClick={() => setZoom((v) => Math.min(3, v + 0.5))}><ZoomIn className="h-4 w-4" /></Button>
        </>}
        <Button asChild variant="ghost" size="icon" title="Abrir original" aria-label="Abrir original"><a href={src} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
        <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label={expanded ? 'Ocultar original' : 'Mostrar original'} aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</Button>
      </div>
    </div>
    <div className={`${expanded ? 'block' : 'hidden'} lg:block h-[280px] lg:h-[65dvh] overflow-auto overscroll-contain`}>
      {pdf ? <iframe title="PDF original del ticket" src={`${src}#view=FitH`} className="h-full w-full border-0" /> : <img src={src} alt="Ticket original" className={`block h-auto max-w-none ${zoom === 1 ? 'w-full' : zoom === 1.5 ? 'w-[150%]' : zoom === 2 ? 'w-[200%]' : zoom === 2.5 ? 'w-[250%]' : 'w-[300%]'}`} />}
    </div>
  </section>;
}