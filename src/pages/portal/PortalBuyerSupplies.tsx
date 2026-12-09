import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Loader2, ShoppingCart, AlertCircle, ChevronRight, Truck, CheckCircle2, Circle } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type Estado = 'pendiente' | 'en_transito' | 'recibido';
interface Line {
  line_id: string;
  consolidation_id: string;
  consolidation_created_at: string;
  proveedor: string;
  insumo: string;
  supply_item_id: string;
  cantidad: number;
  unidad: string;
  sucursal: string;
  solicitante: string;
  comprado: boolean;
  nota_compra: string | null;
  estado: Estado;
  cantidad_comprada: number | null;
  cantidad_recibida: number | null;
  presentacion_id: string | null;
  presentacion: string | null;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' });

const ESTADO: Record<Estado, { label: string; cls: string; icon: typeof Circle }> = {
  pendiente: { label: 'Por comprar', cls: 'bg-muted text-muted-foreground', icon: Circle },
  en_transito: { label: 'En tránsito', cls: 'bg-accent text-accent-foreground', icon: Truck },
  recibido: { label: 'Entregado', cls: 'bg-primary/15 text-primary', icon: CheckCircle2 },
};

const PortalBuyerSupplies = () => {
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [consId, setConsId] = useState('');
  const [filtro, setFiltro] = useState<Estado>('pendiente');
  const [prov, setProv] = useState('all');
  const [sel, setSel] = useState<Line | null>(null);
  const [form, setForm] = useState({ cantidad: '', nota: '', pres: null as string | null });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.rpc('get_buyer_supply_list' as any);
    if (error) { setError(true); setLoading(false); return; }
    const rows = (data as Line[]) || [];
    setLines(rows);
    setConsId((c) => c || rows[0]?.consolidation_id || '');
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const consolidations = useMemo(() => {
    const m = new Map<string, { id: string; date: string; total: number; done: number }>();
    lines.forEach((l) => {
      const c = m.get(l.consolidation_id) || { id: l.consolidation_id, date: l.consolidation_created_at, total: 0, done: 0 };
      c.total++; if (l.estado !== 'pendiente') c.done++;
      m.set(l.consolidation_id, c);
    });
    return Array.from(m.values());
  }, [lines]);

  const current = useMemo(() => lines.filter((l) => l.consolidation_id === consId), [lines, consId]);
  const proveedores = useMemo(() => [...new Set(current.map((l) => l.proveedor))], [current]);
  const counts = useMemo(() => ({
    pendiente: current.filter((l) => l.estado === 'pendiente').length,
    en_transito: current.filter((l) => l.estado === 'en_transito').length,
    recibido: current.filter((l) => l.estado === 'recibido').length,
  }), [current]);

  // proveedor -> insumo -> renglones por sucursal
  const grouped = useMemo(() => {
    const out: Record<string, Record<string, Line[]>> = {};
    current.filter((l) => l.estado === filtro && (prov === 'all' || l.proveedor === prov)).forEach((l) => {
      out[l.proveedor] ??= {};
      (out[l.proveedor][`${l.insumo}__${l.unidad}`] ??= []).push(l);
    });
    return out;
  }, [current, filtro, prov]);

  const open = (l: Line) => {
    setSel(l);
    setForm({ cantidad: String(l.cantidad_comprada ?? l.cantidad), nota: l.nota_compra || '', pres: l.presentacion_id });
  };

  const save = async (comprado: boolean) => {
    if (!sel) return;
    const cant = Number(form.cantidad);
    if (comprado && (!Number.isFinite(cant) || cant < 0)) return toast.error('Pon la cantidad que compraste');
    setBusy(true);
    const { error } = await supabase.rpc('mark_supply_line' as any, {
      p_line_id: sel.line_id, p_comprado: comprado, p_nota: form.nota || null,
      p_cantidad: comprado ? cant : null, p_presentacion: comprado ? form.pres : null,
    });
    setBusy(false);
    if (error) return toast.error(error.message || 'No se pudo guardar');
    toast.success(comprado ? 'Marcado como comprado · En tránsito' : 'Regresó a Por comprar');
    setSel(null);
    load();
  };

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (error) return (
    <Card><CardContent className="py-12 text-center">
      <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
      <p className="text-muted-foreground">No tienes acceso a la lista de compras de insumos.</p>
    </CardContent></Card>
  );

  const cons = consolidations.find((c) => c.id === consId);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><ShoppingCart className="h-6 w-6 text-primary" />Comprar Insumos</h1>
        <p className="text-sm text-muted-foreground mt-1">Toca cada sucursal para marcar lo que compraste. Quien pidió lo verá En tránsito y confirmará cuando lo reciba.</p>
      </div>

      <Tabs defaultValue="lista">
        <TabsContent value="lista" className="mt-4 space-y-4">
          {consolidations.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-muted-foreground">No hay listas consolidadas por comprar.</CardContent></Card>
          ) : (
            <>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <Select value={consId} onValueChange={setConsId}>
                    <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {consolidations.map((c) => <SelectItem key={c.id} value={c.id}>Lista del {fmtDate(c.date)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {cons && (
                    <div>
                      <div className="flex justify-between text-sm mb-1"><span className="text-muted-foreground">Avance</span><span className="font-semibold">{cons.done} de {cons.total} comprados</span></div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${cons.total ? (cons.done / cons.total) * 100 : 0}%` }} /></div>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                    {(['pendiente', 'en_transito', 'recibido'] as Estado[]).map((e) => (
                      <button key={e} onClick={() => setFiltro(e)}
                        className={`rounded-md py-2 text-xs sm:text-sm font-medium transition-colors ${filtro === e ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                        {ESTADO[e].label} <span className="opacity-70">({counts[e]})</span>
                      </button>
                    ))}
                  </div>
                  {proveedores.length > 1 && (
                    <Select value={prov} onValueChange={setProv}>
                      <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos los proveedores</SelectItem>
                        {proveedores.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                </CardContent>
              </Card>

              {Object.keys(grouped).length === 0 && (
                <p className="text-center text-sm text-muted-foreground py-8">Nada en "{ESTADO[filtro].label}".</p>
              )}

              {Object.entries(grouped).map(([p, items]) => (
                <div key={p} className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">{p}</h2>
                  {Object.entries(items).map(([k, ls]) => {
                    const total = ls.reduce((s, l) => s + Number(l.cantidad), 0);
                    return (
                      <Card key={k}>
                        <CardContent className="p-0">
                          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
                            <span className="font-semibold">{ls[0].insumo}</span>
                            <Badge variant="outline" className="whitespace-nowrap">Pedido: {total} {ls[0].unidad}</Badge>
                          </div>
                          <div className="divide-y divide-border">
                            {ls.map((l) => {
                              const E = ESTADO[l.estado];
                              return (
                                <button key={l.line_id} onClick={() => l.estado !== 'recibido' && open(l)}
                                  className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-muted/60">
                                  <E.icon className={`h-5 w-5 shrink-0 ${l.estado === 'pendiente' ? 'text-muted-foreground' : 'text-primary'}`} />
                                  <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium">{l.sucursal} · {l.cantidad} {l.unidad}</div>
                                    <div className="text-xs text-muted-foreground truncate">Pidió: {l.solicitante}</div>
                                    {l.estado !== 'pendiente' && (
                                      <div className="text-xs mt-0.5">
                                        Compraste {l.cantidad_comprada ?? l.cantidad}{l.presentacion ? ` · ${l.presentacion}` : ''}
                                        {l.estado === 'recibido' && ` · recibió ${l.cantidad_recibida ?? '—'}`}
                                      </div>
                                    )}
                                    {l.nota_compra && <div className="text-xs text-primary mt-0.5 truncate">Nota: {l.nota_compra}</div>}
                                  </div>
                                  <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${E.cls}`}>{E.label}</span>
                                  {l.estado !== 'recibido' && <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ))}
            </>
          )}
        </TabsContent>
      </Tabs>

      <Sheet open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {sel && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>{sel.insumo}</SheetTitle>
                <SheetDescription>{sel.sucursal} pidió {sel.cantidad} {sel.unidad} · {sel.solicitante}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 mt-4">
                <div>
                  <Label>Cantidad que compraste</Label>
                  <Input className="h-12 text-lg" type="number" inputMode="decimal" min={0} value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: e.target.value })} />
                  <p className="text-xs text-muted-foreground mt-1">{sel.unidad}</p>
                </div>
                <div>
                  <Label>Comentario para quien pidió (opcional)</Label>
                  <Textarea maxLength={300} rows={2} placeholder="Ej. Solo había 3 kg, compro el resto el lunes" value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} />
                </div>
                <Button className="w-full h-12 text-base" onClick={() => save(true)} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Truck className="h-4 w-4 mr-2" />}
                  {sel.estado === 'en_transito' ? 'Guardar cambios' : 'Marcar comprado'}
                </Button>
                {sel.estado === 'en_transito' && (
                  <Button variant="ghost" className="w-full" onClick={() => save(false)} disabled={busy}>Regresar a Por comprar</Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default PortalBuyerSupplies;
