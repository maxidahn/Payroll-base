import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Loader2, FileCheck2, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DIALOG_SAVE_BAR } from '@/components/settings/SettingsForm';
import { todayMx } from '@/lib/calendarPending';
import { BRANCH_EXPENSES_BUCKET, MAX_COMPROBANTE_BYTES, METODOS_PAGO, requiereTicketCaja, rutaComprobante, validarGasto, type MetodoPago } from '@/lib/branchExpenses';

const SELECT_CLASS = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-base lg:h-10 lg:text-sm';
const db = supabase as any;

export interface BranchExpense {
  id: string; sucursal: string; proveedor: string; fecha: string; monto: number; metodo_pago: MetodoPago;
  detalle: string | null; ticket_caja_path: string | null; comprobante_path: string;
  employee_id: string | null; registrado_por_nombre: string | null; created_at: string;
}

/** Campo de archivo: tomar foto o subir imagen/PDF. `actual` indica que ya hay uno guardado. */
function ArchivoField({ id, label, ayuda, file, actual, onFile }: {
  id: string; label: string; ayuda?: string; file: File | null; actual: boolean; onFile: (f: File | null) => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const pick = (f?: File) => {
    if (!f) return;
    if (f.size > MAX_COMPROBANTE_BYTES) { toast.error('El archivo pesa más de 15 MB'); return; }
    onFile(f);
  };
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="space-y-2">
      <p id={`${id}-label`} className="text-sm font-medium leading-none">{label}</p>
      {ayuda && <p className="text-xs text-muted-foreground">{ayuda}</p>}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label={`Tomar foto: ${label}`} onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={uploadRef} type="file" accept="image/*,application/pdf" className="hidden" aria-label={`Subir archivo: ${label}`} onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {file ? (
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 text-sm">
          <FileCheck2 className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Quitar archivo: ${label}`} onClick={() => onFile(null)}><X className="h-4 w-4" /></Button>
        </div>
      ) : actual ? <p className="text-xs text-muted-foreground">Ya hay un archivo guardado; sube otro solo si quieres reemplazarlo.</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={() => cameraRef.current?.click()}><Camera className="mr-2 h-4 w-4" />Tomar foto</Button>
        <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={() => uploadRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Subir archivo</Button>
      </div>
    </div>
  );
}

export default function BranchExpenseForm({ open, onClose, onSaved, sucursales, sucursalFija, sucursalInicial, editing }: {
  open: boolean; onClose: () => void; onSaved: () => void;
  /** Sucursales elegibles (administrador). */
  sucursales: string[];
  /** El líder registra solo en su sucursal. */
  sucursalFija?: string;
  sucursalInicial?: string;
  editing?: BranchExpense | null;
}) {
  const { user, employeeId } = useAuth();
  const [sucursal, setSucursal] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [fecha, setFecha] = useState(todayMx());
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago | ''>('');
  const [detalle, setDetalle] = useState('');
  const [ticket, setTicket] = useState<File | null>(null);
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSucursal(editing?.sucursal ?? sucursalFija ?? sucursalInicial ?? '');
    setProveedor(editing?.proveedor ?? '');
    setFecha(editing?.fecha ?? todayMx());
    setMonto(editing ? String(editing.monto) : '');
    setMetodo(editing?.metodo_pago ?? '');
    setDetalle(editing?.detalle ?? '');
    setTicket(null); setComprobante(null);
  }, [open, editing, sucursalFija, sucursalInicial]);

  const efectivo = requiereTicketCaja(metodo);

  const save = async () => {
    const problema = validarGasto({
      sucursal, proveedor, fecha, monto, metodo_pago: metodo,
      tieneTicketCaja: !!ticket || !!editing?.ticket_caja_path,
      tieneComprobante: !!comprobante || !!editing?.comprobante_path,
    }, todayMx());
    if (problema) { toast.error(problema); return; }
    if (!user) return;
    setSaving(true);
    const subidos: string[] = [];
    try {
      const subir = async (f: File) => {
        const path = rutaComprobante(user.id, f, crypto.randomUUID());
        const { error } = await supabase.storage.from(BRANCH_EXPENSES_BUCKET).upload(path, f, { contentType: f.type || undefined });
        if (error) throw error;
        subidos.push(path);
        return path;
      };
      const comprobantePath = comprobante ? await subir(comprobante) : editing!.comprobante_path;
      const ticketPath = !efectivo ? null : ticket ? await subir(ticket) : editing!.ticket_caja_path;
      const datos = {
        sucursal, proveedor: proveedor.trim(), fecha, monto: Math.round(Number(monto) * 100) / 100, metodo_pago: metodo,
        detalle: detalle.trim() || null, ticket_caja_path: ticketPath, comprobante_path: comprobantePath,
      };
      const { error } = editing
        ? await db.from('branch_expenses').update(datos).eq('id', editing.id)
        : await db.from('branch_expenses').insert({ ...datos, employee_id: employeeId });
      if (error) throw error;
      if (editing) {
        // Los archivos reemplazados o que ya no aplican dejan de guardarse.
        const viejos = [editing.comprobante_path !== comprobantePath && editing.comprobante_path, editing.ticket_caja_path && editing.ticket_caja_path !== ticketPath && editing.ticket_caja_path].filter(Boolean) as string[];
        if (viejos.length) await supabase.storage.from(BRANCH_EXPENSES_BUCKET).remove(viejos);
      }
      toast.success(editing ? 'Gasto corregido' : 'Gasto registrado');
      onSaved(); onClose();
    } catch (e: any) {
      // Un gasto que no terminó de guardarse no deja archivos sueltos.
      if (subidos.length) await supabase.storage.from(BRANCH_EXPENSES_BUCKET).remove(subidos);
      toast.error('No se pudo guardar el gasto', { description: e?.message });
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Corregir gasto' : 'Registrar gasto'}</DialogTitle>
          <DialogDescription>{sucursalFija ? `Sucursal ${sucursalFija}` : 'Gasto asignado a una sucursal'}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!sucursalFija && (
            <div className="space-y-2">
              <Label htmlFor="ge-sucursal">Sucursal</Label>
              <select id="ge-sucursal" className={SELECT_CLASS} value={sucursal} onChange={e => setSucursal(e.target.value)}>
                <option value="">Elige una…</option>
                {[...new Set([...sucursales, ...(sucursal ? [sucursal] : [])])].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="ge-proveedor">Gasto / Proveedor</Label>
            <Input id="ge-proveedor" className="h-11 rounded-lg" maxLength={150} placeholder="Ej. Ferretería, gas, garrafones" value={proveedor} onChange={e => setProveedor(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="ge-fecha">Fecha</Label>
              <Input id="ge-fecha" className="h-11 rounded-lg" type="date" max={todayMx()} value={fecha} onChange={e => setFecha(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ge-monto">Monto</Label>
              <Input id="ge-monto" className="h-11 rounded-lg" type="number" inputMode="decimal" min={0} step="0.01" placeholder="0.00" value={monto} onChange={e => setMonto(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ge-metodo">Método de pago</Label>
            <select id="ge-metodo" className={SELECT_CLASS} value={metodo} onChange={e => setMetodo(e.target.value as MetodoPago)}>
              <option value="">Elige uno…</option>
              {METODOS_PAGO.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ge-detalle">Detalle (opcional)</Label>
            <Textarea id="ge-detalle" className="rounded-lg" maxLength={1000} rows={2} value={detalle} onChange={e => setDetalle(e.target.value)} />
          </div>
          {efectivo && <ArchivoField id="ge-ticket" label="Ticket de caja" ayuda="Comprobante del retiro de efectivo de la caja." file={ticket} actual={!!editing?.ticket_caja_path} onFile={setTicket} />}
          <ArchivoField id="ge-comprobante" label="Comprobante de gasto" ayuda="Nota, factura o recibo de lo que se pagó." file={comprobante} actual={!!editing?.comprobante_path} onFile={setComprobante} />
        </div>
        <DialogFooter className={DIALOG_SAVE_BAR}>
          <Button type="button" variant="outline" className="h-11 rounded-lg" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="button" className="h-11 rounded-lg" disabled={saving} onClick={save}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}{editing ? 'Guardar cambios' : 'Registrar gasto'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
