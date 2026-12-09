import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Eraser, Check } from 'lucide-react';

export function SignaturePadDialog({ open, onOpenChange, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; onConfirm: (dataUrl: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      const c = canvasRef.current;
      if (!c) return;
      const ratio = window.devicePixelRatio || 1;
      const r = c.getBoundingClientRect();
      c.width = r.width * ratio;
      c.height = r.height * ratio;
      const ctx = c.getContext('2d')!;
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1a1a1a';
      setHasInk(false);
    }, 50);
    return () => clearTimeout(t);
  }, [open]);

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
    setHasInk(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const up = () => { drawing.current = false; };
  const clear = () => {
    const c = canvasRef.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Firma la carta</DialogTitle>
          <DialogDescription>Firma con el dedo dentro del recuadro.</DialogDescription>
        </DialogHeader>
        <canvas
          ref={canvasRef}
          className="h-52 w-full touch-none rounded-xl border-2 border-dashed bg-card"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        />
        <div className="flex justify-between gap-2">
          <Button className="admin-touch rounded-lg" variant="outline" onClick={clear}><Eraser className="mr-2 h-4 w-4" />Borrar</Button>
          <Button className="admin-touch rounded-lg" disabled={!hasInk} onClick={() => onConfirm(canvasRef.current!.toDataURL('image/png'))}>
            <Check className="mr-2 h-4 w-4" />Firmar documento
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
