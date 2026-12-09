import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getSucursales } from '@/lib/appCache';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProcessingOverlay } from '@/components/ui/processing-overlay';
import { Camera, Plus, Receipt, Trash2, ShoppingCart, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import TicketReview from '@/components/portal/TicketReview';
import TicketDocumentViewer from '@/components/portal/TicketDocumentViewer';
import SavedTicketDetail from '@/components/portal/SavedTicketDetail';
import { ticketEstadoLabel } from '@/lib/ticketStatus';
import DeleteTicketDialog from '@/components/portal/DeleteTicketDialog';
import { contentBaseUnit, contentToBase, type ContentUnit } from '@/lib/ticketContent';

interface TicketItem {
  descripcion: string;
  cantidad: number;
  importe: number;
  contenido?: number | null;
  unidad?: ContentUnit | null;
}

interface TicketRow {
  id: string;
  proveedor: string;
  fecha_ticket: string;
  total: number;
  sucursal: string;
  es_gasto_general?: boolean;
  imagen_url: string | null;
  inventario_enviado_at: string | null;
  estado?: string;
  rechazo_nota?: string | null;
  created_at: string;
}

/** Reparte el total entre sucursales según % (el último absorbe el centavo residual). */
const buildAllocations = (total: number, sucs: string[], pcts: Record<string, number>) => {
  const t = Number(total) || 0;
  let acc = 0;
  return sucs.map((s, i) => {
    const pct = Math.round((Number(pcts[s]) || 0) * 100) / 100;
    let importe = Math.round(((t * pct) / 100) * 100) / 100;
    if (i === sucs.length - 1) importe = Math.round((t - acc) * 100) / 100;
    acc = Math.round((acc + importe) * 100) / 100;
    return { sucursal: s, porcentaje: pct, importe };
  });
};

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Comprime la foto en el navegador para subirla rápido desde el celular. */
const compressImage = (file: File, maxSide = 1600, quality = 0.75): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('canvas'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('blob'))), 'image/jpeg', quality);
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

const PortalPurchases = ({ adminMode = false, comprasMode = false }: { adminMode?: boolean; comprasMode?: boolean }) => {
  const confirm = useConfirm();
  const { employeeId, user } = useAuth();
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketRow | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  type Snap = { photoBlob: Blob | null; photoPreview: string; rawText: string; form: any; items: TicketItem[]; esGeneral: boolean; selectedSucs: string[]; pcts: Record<string, number> };
  type Draft = { file: File; snap?: Snap; savedId?: string };
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [idx, setIdx] = useState(0);
  const [batchSucs, setBatchSucs] = useState<string[]>([]);
  const galleryRef = useRef<HTMLInputElement>(null);
  const inBatch = drafts.length > 1;
  const current = drafts[idx];
  const snapshot = (): Snap => ({ photoBlob, photoPreview, rawText, form, items, esGeneral, selectedSucs, pcts });
  const goTo = (i: number, list: Draft[] = drafts, keepCurrent = true) => {
    const next = list.map((d, j) => (keepCurrent && j === idx && !d.savedId && dialogOpen ? { ...d, snap: snapshot() } : d));
    setDrafts(next);
    setIdx(i);
    const d = next[i];
    if (d.snap) {
      const sn = d.snap;
      setPhotoBlob(sn.photoBlob); setPhotoPreview(sn.photoPreview); setRawText(sn.rawText); setForm(sn.form);
      setItems(sn.items); setEsGeneral(sn.esGeneral); setSelectedSucs(sn.selectedSucs); setPcts(sn.pcts);
      setDialogOpen(true);
    } else {
      setDialogOpen(false);
      void handleFile(d.file, batchSucs.length ? batchSucs : [defaultSucursal]);
    }
  };
  const nextPending = (list: Draft[], from: number) => {
    for (let k = 1; k <= list.length; k++) { const j = (from + k) % list.length; if (!list[j].savedId) return j; }
    return -1;
  };
  const advanceAfterSave = (list: Draft[]) => {
    const j = nextPending(list, idx);
    if (j < 0) { setDrafts([]); setIdx(0); setDialogOpen(false); if (list.length > 1) toast.success('Todos los tickets quedaron guardados'); }
    else goTo(j, list, false);
  };
  const exitBatch = async () => {
    const pend = drafts.filter((d) => !d.savedId).length;
    if (inBatch && pend > 0 && !await confirm(`Quedan ${pend} ticket(s) sin guardar. ¿Salir de la carga? No se guardarán.`)) return;
    setDrafts([]); setIdx(0); setDialogOpen(false);
  };
  const openSaved = async (id: string) => {
    const row = tickets.find((t) => t.id === id) || ((await supabase.from('purchase_tickets').select('*').eq('id', id).maybeSingle()).data as any);
    if (row) setDetail(row);
  };
  const [pickSucs, setPickSucs] = useState<string[]>([]);

  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [sucursales, setSucursales] = useState<string[]>([]);
  const [defaultSucursal, setDefaultSucursal] = useState('');
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [isLeader, setIsLeader] = useState(false);
  const canReview = adminMode || isLeader;
  const [processing, setProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('Procesando ticket...');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [form, setForm] = useState({
    proveedor: '',
    numero_ticket: '',
    fecha_ticket: todayISO(),
    sucursal: '',
    total: 0,
    notas: '',
  });
  const [items, setItems] = useState<TicketItem[]>([]);
  const [esGeneral, setEsGeneral] = useState(false);
  const [selectedSucs, setSelectedSucs] = useState<string[]>([]);
  const [pcts, setPcts] = useState<Record<string, number>>({});

  /** Reparte en partes iguales entre las sucursales dadas. */
  const splitEqually = (sucs: string[]) => {
    const n = sucs.length;
    if (n === 0) return setPcts({});
    const base = Math.floor((10000 / n)) / 100;
    const next: Record<string, number> = {};
    sucs.forEach((s) => { next[s] = base; });
    const resto = Math.round((100 - base * n) * 100) / 100;
    if (resto !== 0) next[sucs[n - 1]] = Math.round((base + resto) * 100) / 100;
    setPcts(next);
  };

  const toggleSuc = (s: string) => {
    const next = selectedSucs.includes(s) ? selectedSucs.filter((x) => x !== s) : [...selectedSucs, s];
    setSelectedSucs(next);
    splitEqually(next);
  };

  useEffect(() => {
    const load = async () => {
      if (comprasMode) {
        // Rol Compras externo: sin ficha de empleado; solo nombres públicos de sucursal.
        const { data } = await supabase.rpc('public_feedback_branches');
        const activos = ((data as any[]) || []).map((s) => s.nombre as string);
        setSucursales(activos); setDefaultSucursal(activos[0] || ''); setAllowed(true);
        fetchTickets();
        return;
      }
      if (adminMode) {
        const sucs = await getSucursales();
        const activos = sucs.filter((s) => s.activo !== false).map((s) => s.nombre);
        setSucursales(activos); setDefaultSucursal(activos[0] || ''); setAllowed(true);
        fetchTickets();
        return;
      }
      if (!employeeId) return;
      const [{ data: emp }, sucs] = await Promise.all([
        supabase.from('employees').select('puede_cargar_compras, puede_comprar_insumos, sucursal, es_lider_sucursal').eq('id', employeeId).maybeSingle(),
        getSucursales(),
      ]);
      const activos = sucs.filter((s) => s.activo !== false).map((s) => s.nombre);
      setSucursales(activos);
      setAllowed(!!(emp as any)?.puede_cargar_compras);
      setIsLeader(!!(emp as any)?.es_lider_sucursal);
      setDefaultSucursal((emp as any)?.sucursal || activos[0] || '');
      if ((emp as any)?.puede_cargar_compras) fetchTickets();
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId, adminMode, comprasMode]);

  const fetchTickets = async () => {
    if (adminMode || comprasMode ? !user : !employeeId) return;
    let q = supabase
      .from('purchase_tickets')
      .select('id, proveedor, fecha_ticket, total, sucursal, es_gasto_general, imagen_url, created_at, inventario_enviado_at, estado, rechazo_nota');
    if ((adminMode || comprasMode) && user) q = q.eq('capturado_por_user', user.id);
    else if (employeeId) q = q.eq('capturado_por', employeeId);
    const { data } = await q
      .order('fecha_ticket', { ascending: false })
      .limit(30);
    setTickets((data as any) || []);
  };

  const itemsTotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.importe) || 0), 0),
    [items]
  );

  const pctTotal = useMemo(
    () => Math.round(selectedSucs.reduce((s, x) => s + (Number(pcts[x]) || 0), 0) * 100) / 100,
    [selectedSucs, pcts]
  );

  const allocations = useMemo(
    () => buildAllocations(form.total, selectedSucs, pcts),
    [form.total, selectedSucs, pcts]
  );



  const handleFile = async (file: File, chosen: string[]) => {
    setProcessing(true);
    setProcessingLabel('Procesando ticket...');
    try {
      const blob = await compressImage(file);
      const dataUrl = await blobToDataUrl(blob);
      setPhotoBlob(blob);
      setPhotoPreview(dataUrl);
      const general = chosen.length > 1;
      const mainSuc = general ? (chosen.includes(defaultSucursal) ? defaultSucursal : chosen[0]) : (chosen[0] || defaultSucursal);
      setEsGeneral(general);
      setSelectedSucs(general ? chosen : []);
      if (general) splitEqually(chosen); else setPcts({});

      const { data, error } = await supabase.functions.invoke('parse-purchase-ticket', {
        body: { imageBase64: dataUrl },
      });

      if (error || (data as any)?.error) {
        toast.error('No se pudo leer el ticket automáticamente, captúralo a mano');
        setForm({ proveedor: '', numero_ticket: '', fecha_ticket: todayISO(), sucursal: mainSuc, total: 0, notas: '' });
        setItems([]);
        setRawText('');
      } else {
        const d = data as any;
        setForm({
          proveedor: d.proveedor || '',
          numero_ticket: d.numero_ticket || '',
          fecha_ticket: d.fecha || todayISO(),
          sucursal: mainSuc,
          total: Number(d.total) || 0,
          notas: '',
        });
        setItems(Array.isArray(d.items) ? d.items : []);
        setRawText(d.raw_text || '');
        const dup = await findDuplicate(d.numero_ticket, d.fecha || todayISO());
        if (dup) toast.error(dup, { duration: 10000 });
        else toast.success('Ticket leído, revisa los datos');
      }
      setDialogOpen(true);
    } catch (e) {
      console.error(e);
      toast.error('No se pudo procesar la imagen');
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
      if (galleryRef.current) galleryRef.current.value = '';
    }
  };

  const findDuplicate = async (numero: string | undefined, fecha: string) => {
    if (!numero?.trim()) return null;
    const { data } = await supabase.rpc('find_duplicate_purchase_ticket', { p_numero: numero, p_fecha: fecha });
    const t = (data as any[])?.[0];
    if (!t) return null;
    return `Este ticket (n.º ${numero.trim()}) ya fue cargado el ${new Date(t.created_at).toLocaleDateString('es-MX')} — ${t.proveedor}, $${Number(t.total).toLocaleString('es-MX')}. Elimínalo primero si quieres volver a cargarlo.`;
  };

  const handleSave = async () => {
    if (!user || (!adminMode && !comprasMode && !employeeId)) return;
    if (esGeneral) {
      if (selectedSucs.length < 2) return toast.error('Selecciona al menos 2 sucursales para el gasto general');
      if (pctTotal !== 100) return toast.error('Los porcentajes deben sumar 100%');
    } else if (!form.sucursal) {
      return toast.error('Selecciona la sucursal del gasto');
    }
    if (!form.fecha_ticket) return toast.error('Indica la fecha del ticket');
    if (!form.proveedor.trim()) return toast.error('Indica el proveedor');
    if (!form.numero_ticket.trim()) return toast.error('Indica el número de ticket');
    const dup = await findDuplicate(form.numero_ticket, form.fecha_ticket);
    if (dup) return toast.error(dup, { duration: 10000 });

    setSaving(true);
    setProcessing(true);
    setProcessingLabel('Guardando ticket...');
    try {
      let imagen_url: string | null = null;
      if (photoBlob) {
        const path = comprasMode ? `compras/${user.id}/${Date.now()}.jpg` : adminMode ? `admin/${user.id}/${Date.now()}.jpg` : `${employeeId}/${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from('purchase_tickets')
          .upload(path, photoBlob, { contentType: 'image/jpeg' });
        if (upErr) throw upErr;
        imagen_url = path;
      }

      const { data: ticket, error } = await supabase
        .from('purchase_tickets')
        .insert({
          proveedor: form.proveedor.trim(),
          numero_ticket: form.numero_ticket.trim(),
          fecha_ticket: form.fecha_ticket,
          total: Number(form.total) || 0,
          sucursal: esGeneral ? (selectedSucs.includes(defaultSucursal) ? defaultSucursal : selectedSucs[0]) : form.sucursal,
          es_gasto_general: esGeneral,
          imagen_url,
          notas: form.notas || null,
          raw_text: rawText || null,
          capturado_por: adminMode || comprasMode ? null : employeeId,
          capturado_por_user: user?.id ?? null,
          ...(canReview ? {} : { estado: 'por_aprobar' }),
        })
        .select('id')
        .single();
      if (error) {
        if (imagen_url) await supabase.storage.from('purchase_tickets').remove([imagen_url]);
        if ((error as any).code === '23505') throw new Error('Este ticket ya fue cargado. Elimínalo primero si quieres volver a cargarlo.');
        throw error;
      }

      const validItems = items.filter((it) => it.descripcion.trim());
      if (validItems.length > 0) {
        const { error: itErr } = await supabase.from('purchase_ticket_items').insert(
          validItems.map((it, i) => ({
            ticket_id: (ticket as any).id,
            descripcion: it.descripcion.trim(),
            cantidad: Number(it.cantidad) || 1,
            importe: Number(it.importe) || 0,
            contenido: it.contenido && it.unidad ? contentToBase(Number(it.contenido), it.unidad, contentBaseUnit(it.unidad)) : null,
            orden: i,
          }))
        );
        if (itErr) throw itErr;
      }

      if (esGeneral && allocations.length > 0) {
        const { error: alErr } = await supabase.from('purchase_ticket_allocations').insert(
          allocations.map((a) => ({ ...a, ticket_id: (ticket as any).id }))
        );
        if (alErr) throw alErr;
      }

      toast.success('Ticket guardado');
      const newId = (ticket as any).id as string;
      const updated = drafts.map((d, j) => (j === idx ? { ...d, savedId: newId, snap: snapshot() } : d));
      setDrafts(updated);
      if (canReview && validItems.length > 0) setReviewId(newId); else { if (!canReview) toast.success('Ticket enviado a revisión del administrador'); advanceAfterSave(updated); }
      setDialogOpen(false);
      setPhotoBlob(null);
      setPhotoPreview('');
      setItems([]);
      setEsGeneral(false);
      setSelectedSucs([]);
      setPcts({});
      fetchTickets();
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'No se pudo guardar el ticket');
    } finally {
      setSaving(false);
      setProcessing(false);
    }
  };

  if (allowed === false) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <ShoppingCart className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No tienes acceso al módulo de Compras</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <ProcessingOverlay open={processing} title={processingLabel} />
      <Dialog open={pendingFiles.length > 0} onOpenChange={(o) => { if (!o) { setPendingFiles([]); if (fileRef.current) fileRef.current.value = ''; if (galleryRef.current) galleryRef.current.value = ''; } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{pendingFiles.length > 1 ? `¿Para qué sucursal son estos ${pendingFiles.length} tickets?` : '¿Para qué sucursal es este ticket?'}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium border-b pb-2">
              <Checkbox checked={pickSucs.length === sucursales.length && sucursales.length > 0}
                onCheckedChange={(v) => setPickSucs(v ? [...sucursales] : [])} />Todas
            </label>
            {sucursales.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <Checkbox checked={pickSucs.includes(s)}
                  onCheckedChange={(v) => setPickSucs((p) => (v ? [...p, s] : p.filter((x) => x !== s)))} />{s}
              </label>
            ))}
          </div>
          <Button disabled={!pickSucs.length} onClick={() => { const c = sucursales.filter((s) => pickSucs.includes(s)); const list = pendingFiles.map((f) => ({ file: f })); setPendingFiles([]); setBatchSucs(c); setDrafts(list); setIdx(0); void handleFile(list[0].file, c); }}>
            {pendingFiles.length > 1 ? `Continuar y leer ${pendingFiles.length} tickets` : 'Continuar y leer ticket'}
          </Button>
        </DialogContent>
      </Dialog>
      <TicketReview ticketId={reviewId} canApprove={adminMode} onClose={() => { setReviewId(null); void fetchTickets(); if (drafts.length) advanceAfterSave(drafts); }} />
      <SavedTicketDetail ticket={detail} canStock={canReview} onClose={() => setDetail(null)} onReview={(id) => { setDetail(null); setReviewId(id); }} onDelete={(id) => setDeleteId(id)} />
      <DeleteTicketDialog ticketId={deleteId} onClose={() => setDeleteId(null)} onDeleted={() => { setDetail(null); void fetchTickets(); }} />

      <div>
        <h1 className="text-lg sm:text-2xl font-bold text-foreground">Compras</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">Fotografía el ticket y se cargará el gasto</p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) { setPendingFiles([f]); setPickSucs(defaultSucursal ? [defaultSucursal] : []); }
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const fs = Array.from(e.target.files || []);
          if (fs.length) { setPendingFiles(fs); setPickSucs(defaultSucursal ? [defaultSucursal] : []); }
        }}
      />

      <Button
        className="w-full h-24 text-base flex-col gap-2"
        onClick={() => fileRef.current?.click()}
        disabled={processing}
      >
        <Camera className="h-7 w-7" />
        Tomar foto del ticket
      </Button>
      <Button variant="outline" className="w-full" onClick={() => galleryRef.current?.click()} disabled={processing}>
        <Receipt className="h-4 w-4 mr-2" />Subir varios tickets desde galería
      </Button>
      {inBatch && !dialogOpen && !processing && !reviewId && (
        <div className="flex gap-2 justify-center">
          <Button size="sm" onClick={() => goTo(idx, drafts, false)}>Continuar carga ({drafts.filter((d) => !d.savedId).length} pendientes)</Button>
          <Button size="sm" variant="ghost" onClick={exitBatch}>Salir de la carga</Button>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Mis tickets recientes</h2>
        {tickets.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <Receipt className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Aún no cargaste tickets</p>
            </CardContent>
          </Card>
        ) : (
          tickets.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">{t.proveedor || 'Sin proveedor'}</p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(t.fecha_ticket + 'T12:00:00'), 'dd/MM/yyyy')} · {t.es_gasto_general ? 'General' : t.sucursal}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">{ticketEstadoLabel(t.estado)}</p>
                </div>
                <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-foreground shrink-0">
                  ${Number(t.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </p>
                <Button variant="outline" size="sm" onClick={() => setDetail(t)}><Eye className="h-4 w-4 mr-2" />Ver ticket</Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) { if (inBatch) { setDrafts((l) => l.map((d, j) => (j === idx && !d.savedId ? { ...d, snap: snapshot() } : d))); setDialogOpen(false); } else { setDialogOpen(false); setDrafts([]); } } }}>
        <DialogContent className="sm:max-w-[96vw] lg:max-w-[1400px] max-h-[94dvh] sm:max-h-[94dvh] overflow-y-auto [&_input]:text-base [&_input]:sm:text-sm">
          <DialogHeader>
            <DialogTitle>Revisar ticket{inBatch ? ` ${idx + 1} de ${drafts.length}` : ''}</DialogTitle>
          </DialogHeader>
          {inBatch && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {drafts.map((d, j) => (
                  <Button key={j} type="button" size="sm" variant={j === idx ? 'default' : 'outline'} className="h-7 px-2 text-xs" onClick={() => j !== idx && goTo(j)}>
                    {j + 1}{d.savedId ? ' ✓' : ''}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={idx === 0} onClick={() => goTo(idx - 1)}>Anterior</Button>
                <Button type="button" size="sm" variant="outline" disabled={idx === drafts.length - 1} onClick={() => goTo(idx + 1)}>Siguiente</Button>
                <Button type="button" size="sm" variant="ghost" className="ml-auto text-destructive" onClick={exitBatch}>Salir de la carga</Button>
              </div>
            </div>
          )}
          {current?.savedId && (
            <div className="rounded-md border border-border bg-muted p-3 text-sm flex items-center justify-between gap-2">
              <span>Este ticket ya está guardado.</span>
              <Button type="button" size="sm" variant="outline" onClick={() => current.savedId && void openSaved(current.savedId)}>Ver o corregir</Button>
            </div>
          )}
          <div className={`grid min-w-0 gap-5 ${photoPreview ? 'lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]' : ''}`}>
          {photoPreview && <div className="min-w-0 lg:sticky lg:top-0 lg:self-start"><TicketDocumentViewer src={photoPreview} /></div>}
          <fieldset disabled={!!current?.savedId} className="min-w-0">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Proveedor</Label>
              <Input value={form.proveedor} onChange={(e) => setForm((f) => ({ ...f, proveedor: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Número de ticket</Label>
              <Input value={form.numero_ticket} placeholder="Folio impreso en el ticket" onChange={(e) => setForm((f) => ({ ...f, numero_ticket: e.target.value }))} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Fecha del ticket</Label>
                <Input type="date" value={form.fecha_ticket} onChange={(e) => setForm((f) => ({ ...f, fecha_ticket: e.target.value }))} />
              </div>
              {!esGeneral && (
                <div className="space-y-2">
                  <Label>Sucursal del gasto</Label>
                  <Select value={form.sucursal} onValueChange={(v) => setForm((f) => ({ ...f, sucursal: v }))}>
                    <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
                    <SelectContent>
                      {sucursales.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-border p-3 space-y-3">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="gasto-general"
                  checked={esGeneral}
                  onCheckedChange={(c) => {
                    const v = !!c;
                    setEsGeneral(v);
                    if (v) {
                      const init = form.sucursal ? [form.sucursal] : [];
                      setSelectedSucs(init);
                      splitEqually(init);
                    } else {
                      setSelectedSucs([]);
                      setPcts({});
                    }
                  }}
                />
                <Label htmlFor="gasto-general" className="text-sm leading-tight cursor-pointer">
                  Gasto general (se reparte entre varias sucursales)
                </Label>
              </div>

              {esGeneral && (
                <div className="space-y-2">
                  {sucursales.map((s) => {
                    const sel = selectedSucs.includes(s);
                    const alloc = allocations.find((a) => a.sucursal === s);
                    return (
                      <div key={s} className="flex items-center gap-2">
                        <Checkbox checked={sel} onCheckedChange={() => toggleSuc(s)} id={`suc-${s}`} />
                        <Label htmlFor={`suc-${s}`} className="flex-1 text-sm cursor-pointer truncate">{s}</Label>
                        {sel && (
                          <>
                            <Input
                              className="w-20"
                              type="number"
                              inputMode="decimal"
                              value={pcts[s] ?? 0}
                              onChange={(e) => setPcts((p) => ({ ...p, [s]: parseFloat(e.target.value) || 0 }))}
                            />
                            <span className="text-xs text-muted-foreground w-24 text-right">
                              % · ${Number(alloc?.importe || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between pt-1">
                    <span className={`text-xs ${pctTotal === 100 ? 'text-muted-foreground' : 'text-destructive'}`}>
                      Suma: {pctTotal}%
                    </span>
                    <Button type="button" variant="outline" size="sm" onClick={() => splitEqually(selectedSucs)}>
                      Repartir en partes iguales
                    </Button>
                  </div>
                </div>
              )}
            </div>


            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Detalle de la compra</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems((p) => [...p, { descripcion: '', cantidad: 1, importe: 0 }])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />Agregar
                </Button>
              </div>
              {items.length === 0 && <p className="text-xs text-muted-foreground">Sin artículos detectados</p>}
              {items.map((it, i) => (
                <div key={i} className="grid min-w-0 grid-cols-2 gap-3 rounded-lg border border-border p-3">
                  <label className="col-span-2 space-y-1"><span className="text-xs text-muted-foreground">Artículo {i + 1} · Descripción</span>
                  <Input
                    className="w-full"
                    placeholder="Descripción"
                    value={it.descripcion}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))}
                  />
                  </label>
                  <label className="space-y-1"><span className="text-xs text-muted-foreground">Cantidad comprada</span>
                  <Input
                    className="w-full"
                    type="number"
                    inputMode="decimal"
                    value={it.cantidad}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === i ? { ...x, cantidad: parseFloat(e.target.value) || 0 } : x)))}
                  />
                  </label>
                  <label className="space-y-1"><span className="text-xs text-muted-foreground">Importe con IVA</span>
                  <Input
                    className="w-full"
                    type="number"
                    inputMode="decimal"
                    value={it.importe}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === i ? { ...x, importe: parseFloat(e.target.value) || 0 } : x)))}
                  />
                  </label>
                  <div className="space-y-1"><span className="text-xs text-muted-foreground">Contenido por unidad</span>
                  <div className="flex gap-2">
                  <Input
                    className="min-w-0 flex-1"
                    type="number"
                    inputMode="decimal"
                    placeholder="Cont."
                    aria-label="Contenido por unidad"
                    value={it.contenido ?? ''}
                    onChange={(e) => setItems((p) => p.map((x, j) => (j === i ? { ...x, contenido: e.target.value === '' ? null : parseFloat(e.target.value) || 0 } : x)))}
                  />
                  <Select value={it.unidad || '__empty__'} onValueChange={(v) => setItems((p) => p.map((x, j) => (j === i ? { ...x, unidad: v === '__empty__' ? null : v as ContentUnit } : x)))}>
                    <SelectTrigger className="w-20 shrink-0" aria-label="Unidad"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="__empty__">—</SelectItem>{(['g', 'kg', 'ml', 'L', 'pza'] as ContentUnit[]).map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                  </Select>
                  </div></div>
                  <Button type="button" variant="ghost" size="icon" className="self-end justify-self-end" aria-label={`Eliminar artículo ${i + 1}`} title="Eliminar artículo" onClick={() => setItems((p) => p.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
              {items.length > 0 && (
                <p className="text-[11px] text-muted-foreground text-right">
                  Suma del detalle: ${itemsTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Total del ticket</Label>
              <Input
                type="number"
                inputMode="decimal"
                value={form.total}
                onChange={(e) => setForm((f) => ({ ...f, total: parseFloat(e.target.value) || 0 }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Notas (opcional)</Label>
              <Textarea value={form.notas} onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))} className="min-h-[60px]" />
            </div>

            <Button className="w-full" onClick={handleSave} disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar ticket'}
            </Button>
          </div>
          </fieldset>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PortalPurchases;
