import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Popup {
  id: string;
  titulo: string;
  emoji: string;
  mensaje: string;
}

const SESSION_KEY = 'portal_popups_seen_v1';

const getSeen = (): string[] => {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]'); } catch { return []; }
};
const markSeen = (id: string) => {
  const list = getSeen();
  if (!list.includes(id)) {
    list.push(id);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(list));
  }
};

const PortalPopupDialog = () => {
  const { user } = useAuth();
  const [queue, setQueue] = useState<Popup[]>([]);
  const [current, setCurrent] = useState<Popup | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data: emp } = await supabase
        .from('employees')
        .select('sucursal')
        .eq('auth_user_id', user.id)
        .maybeSingle();
      const empSucursal = (emp as any)?.sucursal as string | undefined;

      const { data, error } = await supabase
        .from('portal_popups')
        .select('id, titulo, emoji, mensaje, sucursales')
        .eq('activo', true)
        .lte('fecha_inicio', today)
        .gte('fecha_fin', today)
        .order('created_at', { ascending: false });
      if (error || !data) return;
      const seen = getSeen();
      const pending = (data as any[]).filter(p => {
        if (seen.includes(p.id)) return false;
        const list: string[] = Array.isArray(p.sucursales) ? p.sucursales : [];
        if (list.length === 0) return true; // todas
        return empSucursal ? list.includes(empSucursal) : false;
      }) as Popup[];
      if (pending.length) {
        setQueue(pending.slice(1));
        setCurrent(pending[0]);
      }
    })();
  }, [user?.id]);

  const handleClose = () => {
    if (current) markSeen(current.id);
    if (queue.length) {
      setCurrent(queue[0]);
      setQueue(q => q.slice(1));
    } else {
      setCurrent(null);
    }
  };

  if (!current) return null;

  return (
    <Dialog open={!!current} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <span className="text-2xl" aria-hidden>{current.emoji}</span>
            <span>{current.titulo}</span>
          </DialogTitle>
          <DialogDescription className="text-base text-foreground whitespace-pre-wrap pt-2">
            {current.mensaje}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={handleClose} className="bg-emerald-600 hover:bg-emerald-700">
            Entendido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PortalPopupDialog;
