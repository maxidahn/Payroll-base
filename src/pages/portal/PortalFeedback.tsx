import { PageHeader } from '@/components/admin/PageHeader';
import { QuickSheet, FilterChips } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { PrivateImage } from '@/components/PrivateImage';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, MessageSquare, CheckCheck, Phone, Image as ImageIcon, Eye, MapPin, Calendar } from 'lucide-react';
import { toast } from 'sonner';

interface FeedbackRow {
  id: string;
  nombre: string | null;
  telefono: string | null;
  sucursal: string;
  comentario: string;
  imagen_url: string | null;
  leido: boolean;
  leido_at: string | null;
  created_at: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

export default function PortalFeedback() {
  const { isAdmin, rolesLoaded } = useAuth();
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSuc, setFilterSuc] = useState<string>('all');
  const [filterEstado, setFilterEstado] = useState<'all' | 'unread' | 'read'>('all');
  const [selected, setSelected] = useState<FeedbackRow | null>(null);
  const [imageZoom, setImageZoom] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('feedback_comments')
      .select('id, nombre, telefono, sucursal, comentario, imagen_url, leido, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Error al cargar comentarios');
    } else {
      setRows((data || []) as FeedbackRow[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  const sucursales = useMemo(() => Array.from(new Set(rows.map((r) => r.sucursal))).sort(), [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (filterSuc !== 'all' && r.sucursal !== filterSuc) return false;
        if (filterEstado === 'unread' && r.leido) return false;
        if (filterEstado === 'read' && !r.leido) return false;
        return true;
      }),
    [rows, filterSuc, filterEstado],
  );

  const unreadCount = rows.filter((r) => !r.leido).length;

  const markAsRead = async (id: string) => {
    const { error } = await supabase
      .from('feedback_comments')
      .update({ leido: true, leido_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      toast.error('No se pudo marcar como leído');
      return;
    }
    window.dispatchEvent(new Event('feedback-unread-refresh'));
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, leido: true, leido_at: new Date().toISOString() } : r)));
    if (selected?.id === id) setSelected({ ...selected, leido: true });
  };

  const markAllAsRead = async () => {
    const ids = filtered.filter((r) => !r.leido).map((r) => r.id);
    if (ids.length === 0) return;
    const { error } = await supabase
      .from('feedback_comments')
      .update({ leido: true, leido_at: new Date().toISOString() })
      .in('id', ids);
    if (error) {
      toast.error('Error al marcar todos como leídos');
      return;
    }
    toast.success(`${ids.length} comentario(s) marcados como leídos`);
    load();
    window.dispatchEvent(new Event('feedback-unread-refresh'));
  };

  if (!rolesLoaded) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) return <Navigate to="/portal" replace />;

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader title={<>Quejas y Sugerencias</>} description={<span className="tabular-nums">{unreadCount > 0 ? `${unreadCount} sin leer` : 'Todo al día'}</span>} actions={filtered.some((r) => !r.leido) ? (
        <Button className="admin-touch w-full rounded-lg lg:w-auto" variant="outline" onClick={markAllAsRead}><CheckCheck className="h-4 w-4 mr-1" /> Marcar todos como leídos</Button>
      ) : undefined} />

      <div className="space-y-3">
        <FilterChips<'all' | 'unread' | 'read'> label="Estado" value={filterEstado} onChange={setFilterEstado} options={[{ value: 'all', label: 'Todos', count: rows.length }, { value: 'unread', label: 'No leídos', count: unreadCount }, { value: 'read', label: 'Leídos', count: rows.length - unreadCount }]} />
        {sucursales.length > 1 && <FilterChips<string> label="Sucursal" value={filterSuc} onChange={setFilterSuc} options={[{ value: 'all', label: 'Todas las sucursales' }, ...sucursales.map((s) => ({ value: s, label: s }))]} />}
      </div>

      {loading ? <PageSkeleton rows={5} /> : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card shadow-elev-sm"><EmptyState icon={MessageSquare} text={<>No hay comentarios para mostrar.</>} /></div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm">
          {filtered.map((r) => (
            <li key={r.id}><button type="button" onClick={() => setSelected(r)} className="flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/40">
              <span aria-label={r.leido ? undefined : 'No leído'} className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${r.leido ? 'bg-transparent' : 'bg-primary'}`} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3"><span className={`truncate ${r.leido ? 'font-medium' : 'font-semibold'}`}>{r.nombre || 'Anónimo'}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatDate(r.created_at)}</span></span>
                <span className="block text-xs text-muted-foreground">{r.sucursal}{r.imagen_url ? ' · con foto' : ''}</span>
                <span className="mt-1 line-clamp-2 block break-words text-sm text-foreground/90">{r.comentario}</span>
              </span>
            </button></li>
          ))}
        </ul>
      )}

      <QuickSheet open={!!selected} onClose={() => setSelected(null)} title={selected?.nombre || 'Anónimo'} description={selected ? `${selected.sucursal} · ${formatDate(selected.created_at)}` : undefined}>
        {selected && <div className="mt-5 space-y-4">
          <StatusIndicator tone={selected.leido ? 'muted' : 'primary'}>{selected.leido ? 'Leído' : 'No leído'}</StatusIndicator>
          <p className="whitespace-pre-wrap break-words rounded-lg bg-muted/40 p-3 text-sm">{selected.comentario}</p>
          {selected.imagen_url && <button onClick={() => setImageZoom(selected.imagen_url)} className="block w-full" aria-label="Ampliar imagen">
            <PrivateImage bucket="feedback_images" src={selected.imagen_url} alt="Adjunto" className="max-h-80 w-full rounded-lg border border-border bg-muted object-contain" />
          </button>}
          <div className="grid gap-2">
            {selected.telefono && <Button asChild variant="outline" className="admin-touch gap-2 rounded-lg"><a href={waLink(selected.telefono)} target="_blank" rel="noopener noreferrer"><Phone className="h-4 w-4" />WhatsApp {selected.telefono}</a></Button>}
            {!selected.leido && <Button onClick={() => markAsRead(selected.id)} className="admin-touch gap-2 rounded-lg"><CheckCheck className="h-4 w-4" />Marcar como leído</Button>}
          </div>
        </div>}
      </QuickSheet>

      {/* Image zoom */}
      <Dialog open={!!imageZoom} onOpenChange={(o) => !o && setImageZoom(null)}>
        <DialogContent className="sm:max-w-3xl p-2 bg-black/95 border-0 rounded-xl shadow-elev-lg">
          {imageZoom && <PrivateImage bucket="feedback_images" src={imageZoom} alt="Imagen" className="w-full h-auto max-h-[85vh] object-contain" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
