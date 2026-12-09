import { nombreEmpresa } from '@/lib/empresa';
import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Eye, Printer, Loader2, PenLine, Share2 } from 'lucide-react';
import { SignaturePadDialog } from '@/components/SignaturePadDialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { buildRecommendationLetterHtml, printRecommendationLetter, shareRecommendationLetterPdf, RecommendationLetterData } from '@/lib/generateRecommendationLetterPDF';

interface Emp { id: string; nombre: string; apellido: string | null; puesto: string; fecha_ingreso: string; fecha_fin_contrato: string | null; activo: boolean | null; }
interface Letter { id: string; fecha_carta: string; fecha_inicio: string; fecha_fin: string | null; puesto: string | null; texto: string; firmante_nombre: string; firmante_cargo: string | null; firma_imagen?: string | null; }

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
const defaultText = (nombre: string) =>
  `Durante su estancia, ${nombre} demostró responsabilidad, honestidad, puntualidad y compromiso con su trabajo, así como una excelente disposición para el trabajo en equipo y el trato con nuestros clientes.\nPor lo anterior, no tenemos inconveniente en recomendarle ampliamente para cualquier puesto o actividad que desee desempeñar.`;

export function RecommendationLetterDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [empId, setEmpId] = useState('');
  const [fechaCarta, setFechaCarta] = useState(today());
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [puesto, setPuesto] = useState('');
  const [texto, setTexto] = useState('');
  const [firmante, setFirmante] = useState('');
  const [cargo, setCargo] = useState('Administración');
  const [letters, setLetters] = useState<Letter[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [lastSaved, setLastSaved] = useState<RecommendationLetterData | null>(null);

  useEffect(() => {
    if (!open) return;
    supabase.from('employees').select('id,nombre,apellido,puesto,fecha_ingreso,fecha_fin_contrato,activo').order('nombre')
      .then(({ data }) => setEmployees((data as Emp[]) || []));
    if (user) {
      supabase.from('user_roles').select('nickname').eq('user_id', user.id).not('nickname', 'is', null).limit(1)
        .then(({ data }) => setFirmante(data?.[0]?.nickname || (user.user_metadata as any)?.full_name || user.email || ''));
    }
  }, [open, user]);

  const emp = useMemo(() => employees.find((e) => e.id === empId), [employees, empId]);
  const fullName = emp ? `${emp.nombre} ${emp.apellido ?? ''}`.trim() : '';

  const loadLetters = async (id: string) => {
    const { data } = await supabase.from('recommendation_letters').select('*').eq('employee_id', id).order('created_at', { ascending: false });
    setLetters((data as Letter[]) || []);
  };

  const selectEmp = (id: string) => {
    setEmpId(id);
    const e = employees.find((x) => x.id === id);
    if (!e) return;
    setFechaInicio(e.fecha_ingreso);
    setFechaFin(e.activo ? '' : e.fecha_fin_contrato || '');
    if (!e.activo) {
      supabase.from('liquidaciones').select('fecha_liquidacion').eq('employee_id', id)
        .order('fecha_liquidacion', { ascending: false }).limit(1)
        .then(({ data }) => { if (data?.[0]?.fecha_liquidacion) setFechaFin(data[0].fecha_liquidacion); });
    }
    setPuesto(e.puesto);
    setTexto(defaultText(`${e.nombre} ${e.apellido ?? ''}`.trim()));
    setPreview(null);
    setLastSaved(null);
    loadLetters(id);
  };

  const data = (): RecommendationLetterData => ({
    nombreCompleto: fullName, puesto, fechaCarta, fechaInicio, fechaFin: fechaFin || null, texto, firmanteNombre: firmante, firmanteCargo: cargo,
  });

  const valid = emp && fechaInicio && fechaCarta && texto.trim() && firmante.trim();

  const saveAndPrint = async (firma: string) => {
    if (!valid) return toast.error('Completa los datos de la carta');
    setSignOpen(false);
    setSaving(true);
    const { error } = await supabase.from('recommendation_letters').insert({
      employee_id: empId, fecha_carta: fechaCarta, fecha_inicio: fechaInicio, fecha_fin: fechaFin || null,
      puesto, texto, firmante_nombre: firmante, firmante_cargo: cargo, firma_imagen: firma, created_by: user?.id,
    });
    setSaving(false);
    if (error) return toast.error('No se pudo guardar la carta');
    toast.success('Carta guardada');
    const d = { ...data(), firmaImagen: firma };
    setLastSaved(d);
    setPreview(buildRecommendationLetterHtml(d));
    loadLetters(empId);
  };

  const letterData = (l: Letter): RecommendationLetterData => ({ nombreCompleto: fullName, puesto: l.puesto, fechaCarta: l.fecha_carta, fechaInicio: l.fecha_inicio, fechaFin: l.fecha_fin, texto: l.texto, firmanteNombre: l.firmante_nombre, firmanteCargo: l.firmante_cargo, firmaImagen: l.firma_imagen });
  const reprint = (l: Letter) => printRecommendationLetter(letterData(l));

  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl rounded-xl shadow-elev-lg">
        <DialogHeader><DialogTitle>Carta de Recomendación</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Empleado</Label>
            <Select value={empId} onValueChange={selectEmp}>
              <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Selecciona un empleado" /></SelectTrigger>
              <SelectContent className="rounded-xl shadow-elev-lg">
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id}>{e.nombre} {e.apellido} {e.activo ? '' : '(inactivo)'}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {emp && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Puesto</Label><Input className="admin-field rounded-lg" value={puesto} onChange={(e) => setPuesto(e.target.value)} /></div>
                <div><Label>Fecha de la carta</Label><Input className="admin-field rounded-lg" type="date" value={fechaCarta} onChange={(e) => setFechaCarta(e.target.value)} /></div>
                <div><Label>Fecha de inicio</Label><Input className="admin-field rounded-lg" type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} /></div>
                <div><Label>Fecha de fin (vacío = a la fecha)</Label><Input className="admin-field rounded-lg" type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} /></div>
              </div>
              <div><Label>Texto de recomendación</Label><Textarea className="admin-field rounded-lg" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Firma</Label><Input className="admin-field rounded-lg" value={firmante} onChange={(e) => setFirmante(e.target.value)} /></div>
                <div><Label>Cargo</Label><Input className="admin-field rounded-lg" value={cargo} onChange={(e) => setCargo(e.target.value)} /></div>
              </div>
              <p className="text-xs text-muted-foreground">En nombre de {nombreEmpresa()}. Al dar Siguiente podrás firmar con el dedo y luego compartir el PDF.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setPreview(preview ? null : buildRecommendationLetterHtml(data()))} disabled={!valid}>
                  <Eye className="mr-2 h-4 w-4" />{preview ? 'Ocultar vista previa' : 'Vista previa'}
                </Button>
                <Button className="admin-touch rounded-lg" onClick={() => setSignOpen(true)} disabled={!valid || saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PenLine className="mr-2 h-4 w-4" />}Siguiente: firmar
                </Button>
              </div>
              {lastSaved && (
                <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/40 p-3">
                  <span className="w-full text-sm font-medium">Carta firmada y guardada</span>
                  <Button className="flex-1 admin-touch" onClick={() => shareRecommendationLetterPdf(lastSaved)}><Share2 className="mr-2 h-4 w-4" />Compartir PDF</Button>
                  <Button className="flex-1 admin-touch" variant="outline" onClick={() => printRecommendationLetter(lastSaved)}><Printer className="mr-2 h-4 w-4" />Imprimir</Button>
                </div>
              )}
              {preview && <iframe title="Vista previa" srcDoc={preview} className="h-[500px] w-full rounded-lg border bg-background" />}
              <div>
                <h4 className="mb-2 text-sm font-semibold">Cartas emitidas</h4>
                {letters.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aún no hay cartas para este empleado.</p>
                ) : (
                  <div className="space-y-2">
                    {letters.map((l) => (
                      <div key={l.id} className="flex items-center justify-between rounded-lg border p-2 text-sm">
                        <span>{fmt(l.fecha_carta)} · {l.firmante_nombre}</span>
                        <div className="flex gap-1">
                          <Button className="admin-touch rounded-lg" size="sm" variant="ghost" onClick={() => shareRecommendationLetterPdf(letterData(l))}><Share2 className="mr-1 h-3.5 w-3.5" />Compartir</Button>
                          <Button className="admin-touch rounded-lg" size="sm" variant="ghost" onClick={() => reprint(l)}><Printer className="mr-1 h-3.5 w-3.5" />Ver / Reimprimir</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
      <SignaturePadDialog open={signOpen} onOpenChange={setSignOpen} onConfirm={saveAndPrint} />
    </Dialog>
  );
}
