import { useQuery } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MessageSquareWarning, ImageIcon } from 'lucide-react';
import { useUnreadFeedbackCount } from '@/lib/useAdminCounts';

type Item = { id: string; sucursal: string; comentario: string; imagen_url: string | null; created_at: string };

export default function FeedbackPreviewCard() {
  // Comparte la consulta con el contador del menú lateral (misma query key)
  const { data: count = 0 } = useUnreadFeedbackCount();

  // Se renueva cuando cambia el contador de no leídas (mismo disparador que el menú).
  const { data: items = null } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'feedback-preview', count],
    queryFn: async () => {
      const { data } = await supabase.from('feedback_comments').select('id, sucursal, comentario, imagen_url, created_at')
        .eq('leido', false).order('created_at', { ascending: false }).limit(5);
      return (data || []) as Item[];
    },
    placeholderData: (previous) => previous,
  });

  return (
    <Card className="h-full rounded-xl shadow-elev-sm">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-base">
          <span className="flex items-center gap-2"><MessageSquareWarning className="h-5 w-5 text-primary" />Quejas y sugerencias
            {count > 0 && <Badge variant="destructive">{count} sin leer</Badge>}
          </span>
          <Link to="/portal/feedback" className="text-xs font-normal text-primary">Ver todas</Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items === null && <div className="h-20 animate-pulse rounded-lg bg-muted" />}
        {items?.length === 0 && <p className="py-3 text-sm text-muted-foreground">Sin comentarios nuevos</p>}
        {items?.map((f) => (
          <div key={f.id} className="rounded-lg border p-3">
            <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="text-[10px]">{f.sucursal}</Badge>
              <span className="flex items-center gap-1">
                {f.imagen_url && <ImageIcon className="h-3 w-3" />}
                {new Date(f.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })}
              </span>
            </div>
            <p className="line-clamp-2 text-sm">{f.comentario}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
