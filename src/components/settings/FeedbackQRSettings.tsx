import { urlApp } from '@/lib/empresa';
import { useCachedRead } from '@/hooks/useCachedRead';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, MessageSquare, Loader2, QrCode } from 'lucide-react';
import { toast } from 'sonner';
// generateFeedbackSignPDF se importa dinámicamente al descargar (jspdf es pesado)

interface Sucursal {
  id: string;
  nombre: string;
}


export default function FeedbackQRSettings() {
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useCachedRead('feedback_sucursales', async () => {
      const { data, error } = await supabase
        .from('sucursales')
        .select('id, nombre')
        .eq('activo', true)
        .order('nombre');
      if (error) { toast.error('Error al cargar sucursales'); throw error; }
      return data || [];
    }, (data) => {
      setSucursales(data);
      setLoading(false);
    }, () => setLoading(false));

  const handleDownload = async (s: Sucursal) => {
    setDownloadingId(s.id);
    try {
      const { generateFeedbackSignPDF } = await import('@/lib/generateFeedbackQRPDF');
      await generateFeedbackSignPDF({
        sucursalNombre: s.nombre,
        feedbackUrl: `${urlApp()}/feedback/${s.id}`,
      });
      toast.success('Letrero descargado');
    } catch (e: any) {
      toast.error(e?.message || 'Error al generar PDF');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Quejas y Sugerencias</CardTitle>
            <CardDescription>
              Descarga el letrero con QR para imprimir y colocar en cada sucursal. Los clientes podrán escanearlo
              y enviar comentarios directo a los dueños.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : sucursales.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay sucursales activas.</p>
        ) : (
          <div className="space-y-2">
            {sucursales.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <QrCode className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{s.nombre}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {urlApp()}/feedback/{s.id.slice(0, 8)}…
                    </p>
                  </div>
                </div>
                <Button className="admin-touch rounded-lg"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownload(s)}
                  disabled={downloadingId === s.id}
                >
                  {downloadingId === s.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-1" /> Letrero PDF
                    </>
                  )}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
