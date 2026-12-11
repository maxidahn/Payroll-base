import { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Landmark, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EMPRESA_BUCKET, logoPublicUrl, useEmpresa, useInvalidateEmpresa, type Empresa } from '@/lib/empresa';
import { GIROS, GIRO_OTRO, categoriasParaGiro, giroDe } from '@/lib/giro';

type Form = Pick<Empresa, 'nombre_comercial' | 'razon_social' | 'rfc' | 'domicilio' | 'ciudad' | 'telefono' | 'correo_contacto' | 'giro' | 'giro_otro' | 'color_principal' | 'sitio_web' | 'remitente_nombre' | 'remitente_email' | 'dominio_app'>;
const CAMPOS: (keyof Form)[] = ['nombre_comercial', 'razon_social', 'rfc', 'domicilio', 'ciudad', 'telefono', 'correo_contacto', 'giro', 'giro_otro', 'color_principal', 'sitio_web', 'remitente_nombre', 'remitente_email', 'dominio_app'];
const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const toForm = (e: Empresa): Form => Object.fromEntries(CAMPOS.map((k) => [k, (e[k] as string | null) ?? ''])) as Form;

function LogoField({ label, hint, path, onUpload, onRemove, dark }: {
  label: string; hint: string; path: string | null; dark?: boolean;
  onUpload: (file: File) => Promise<void>; onRemove: () => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const url = logoPublicUrl(path);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className={`flex h-24 items-center justify-center rounded-lg border border-dashed ${dark ? 'bg-neutral-900' : 'bg-white'}`}>
        {url ? <img src={url} alt={label} className="max-h-20 max-w-[80%] object-contain" /> : <span className={`text-xs ${dark ? 'text-neutral-400' : 'text-neutral-500'}`}>Sin logo</span>}
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(() => onUpload(f)); }} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="admin-touch rounded-lg" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}{url ? 'Cambiar' : 'Subir'}
        </Button>
        {url && <Button type="button" variant="ghost" className="admin-touch rounded-lg text-destructive" disabled={busy} onClick={() => void run(onRemove)}><Trash2 className="mr-2 h-4 w-4" />Quitar</Button>}
      </div>
    </div>
  );
}

/** Al cambiar de giro, la categoría de reconocimientos propia del giro toma su nombre (si nadie la renombró). */
async function ajustarReconocimientos(giro: string) {
  const { data } = await supabase.from('configuraciones').select('valor').eq('clave', 'kudos_categories').maybeSingle();
  if (!data?.valor) return;
  try {
    const actuales = JSON.parse(data.valor);
    if (!Array.isArray(actuales)) return;
    const nuevas = JSON.stringify(categoriasParaGiro(actuales, giroDe({ giro })));
    if (nuevas !== JSON.stringify(actuales)) await supabase.from('configuraciones').update({ valor: nuevas }).eq('clave', 'kudos_categories');
  } catch { /* lista editada a mano con otro formato: se deja como está */ }
}

/** Configuración → Ficha de la empresa (solo admin). */
export default function EmpresaSettings() {
  const { isAdmin } = useAuth();
  const { empresa, loading } = useEmpresa();
  const invalidate = useInvalidateEmpresa();
  const [form, setForm] = useState<Form>(() => toForm(empresa));
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!loading) setForm(toForm(empresa)); }, [loading, empresa]);

  if (!isAdmin) return <p className="text-sm text-muted-foreground">Solo un administrador puede editar la ficha de la empresa.</p>;

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const nombre = (form.nombre_comercial || '').trim();
    if (!nombre) return toast.error('El nombre comercial es obligatorio');
    const giro = (form.giro || '').trim();
    if (!giro) return toast.error('Elige el giro de la empresa');
    const giroOtro = giro === GIRO_OTRO ? (form.giro_otro || '').trim() : '';
    if (giro === GIRO_OTRO && !giroOtro) return toast.error('Escribe a qué se dedica la empresa');
    const rfc = (form.rfc || '').trim().toUpperCase();
    if (rfc && !RFC_RE.test(rfc)) return toast.error('El RFC no tiene un formato válido');
    const email = (form.remitente_email || '').trim();
    if (email && !EMAIL_RE.test(email)) return toast.error('El correo remitente no es válido');
    const contacto = (form.correo_contacto || '').trim();
    if (contacto && !EMAIL_RE.test(contacto)) return toast.error('El correo de contacto no es válido');
    const color = (form.color_principal || '').trim();
    if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return toast.error('El color debe tener el formato #RRGGBB');
    setSaving(true);
    const clean = Object.fromEntries(CAMPOS.map((k) => [k, (form[k] || '').trim() || null])) as Record<keyof Form, string | null>;
    const { error } = await supabase.from('empresa_config').update({ ...clean, nombre_comercial: nombre, rfc: rfc || null, giro, giro_otro: giroOtro || null }).eq('id', 1);
    setSaving(false);
    if (error) return toast.error('No se pudo guardar', { description: error.message });
    if (giro !== (empresa.giro || '')) await ajustarReconocimientos(giro);
    toast.success('Ficha de la empresa guardada');
    await invalidate();
  };

  const uploadLogo = (campo: 'logo_claro_path' | 'logo_oscuro_path') => async (file: File) => {
    if (file.size > 2 * 1024 * 1024) { toast.error('El logo debe pesar menos de 2 MB'); return; }
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
    const path = `${campo === 'logo_claro_path' ? 'claro' : 'oscuro'}-${Date.now()}.${ext}`;
    const up = await supabase.storage.from(EMPRESA_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) { toast.error('No se pudo subir el logo', { description: up.error.message }); return; }
    const anterior = empresa[campo];
    const { error } = await supabase.from('empresa_config').update(campo === 'logo_claro_path' ? { logo_claro_path: path } : { logo_oscuro_path: path }).eq('id', 1);
    if (error) { toast.error('No se pudo guardar el logo', { description: error.message }); return; }
    if (anterior) await supabase.storage.from(EMPRESA_BUCKET).remove([anterior]);
    toast.success('Logo actualizado');
    await invalidate();
  };
  const removeLogo = (campo: 'logo_claro_path' | 'logo_oscuro_path') => async () => {
    const anterior = empresa[campo];
    const { error } = await supabase.from('empresa_config').update(campo === 'logo_claro_path' ? { logo_claro_path: null } : { logo_oscuro_path: null }).eq('id', 1);
    if (error) { toast.error('No se pudo quitar el logo', { description: error.message }); return; }
    if (anterior) await supabase.storage.from(EMPRESA_BUCKET).remove([anterior]);
    await invalidate();
  };

  return (
    <div className="space-y-6">
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex items-center gap-2"><Landmark className="h-5 w-5 text-primary" /><CardTitle>Ficha de la empresa</CardTitle></div>
          <CardDescription>Estos datos aparecen en la pantalla de ingreso, el menú, los recibos, finiquitos, cartas, cotizaciones, carteles QR y correos.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="emp-nombre">Nombre comercial *</Label><Input id="emp-nombre" className="admin-field rounded-lg" value={form.nombre_comercial || ''} onChange={set('nombre_comercial')} placeholder="Como te conocen tus empleados" /></div>
            <div><Label htmlFor="emp-razon">Razón social</Label><Input id="emp-razon" className="admin-field rounded-lg" value={form.razon_social || ''} onChange={set('razon_social')} placeholder="Empresa S.A. de C.V." /></div>
            <div>
              <Label htmlFor="emp-giro">Giro *</Label>
              <Select value={form.giro || ''} onValueChange={(v) => setForm((f) => ({ ...f, giro: v }))}>
                <SelectTrigger id="emp-giro" className="admin-field rounded-lg"><SelectValue placeholder="¿A qué se dedica la empresa?" /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">{GIROS.map((g) => <SelectItem key={g.clave} value={g.clave}>{g.nombre}</SelectItem>)}</SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">Adapta los nombres y ejemplos de la app a tu negocio.</p>
            </div>
            {form.giro === GIRO_OTRO
              ? <div><Label htmlFor="emp-giro-otro">¿Cuál es el giro? *</Label><Input id="emp-giro-otro" className="admin-field rounded-lg" value={form.giro_otro || ''} onChange={set('giro_otro')} maxLength={60} placeholder="Ej. Vivero, mueblería, gimnasio" /></div>
              : <div className="hidden sm:block" />}
            <div><Label htmlFor="emp-rfc">RFC</Label><Input id="emp-rfc" className="admin-field rounded-lg uppercase" value={form.rfc || ''} onChange={set('rfc')} maxLength={13} placeholder="XAXX010101000" /></div>
            <div><Label htmlFor="emp-ciudad">Ciudad</Label><Input id="emp-ciudad" className="admin-field rounded-lg" value={form.ciudad || ''} onChange={set('ciudad')} placeholder="Para «Ciudad, a fecha» en documentos" /></div>
          </div>
          <div><Label htmlFor="emp-domicilio">Domicilio</Label><Textarea id="emp-domicilio" className="admin-field rounded-lg" rows={2} value={form.domicilio || ''} onChange={set('domicilio')} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="emp-telefono">Teléfono</Label><Input id="emp-telefono" type="tel" className="admin-field rounded-lg" value={form.telefono || ''} onChange={set('telefono')} maxLength={30} placeholder="33 1234 5678" /></div>
            <div><Label htmlFor="emp-contacto">Correo de contacto</Label><Input id="emp-contacto" type="email" className="admin-field rounded-lg" value={form.correo_contacto || ''} onChange={set('correo_contacto')} placeholder="contacto@tuempresa.com" /></div>
            <div><Label htmlFor="emp-web">Sitio web</Label><Input id="emp-web" className="admin-field rounded-lg" value={form.sitio_web || ''} onChange={set('sitio_web')} placeholder="www.tuempresa.com" /></div>
            <div><Label htmlFor="emp-dominio">Dominio de la app</Label><Input id="emp-dominio" className="admin-field rounded-lg" value={form.dominio_app || ''} onChange={set('dominio_app')} placeholder="nomina.tuempresa.com" /><p className="mt-1 text-xs text-muted-foreground">Se usa en los QR y en los enlaces de los correos.</p></div>
            <div><Label htmlFor="emp-rem-nombre">Nombre del remitente de correos</Label><Input id="emp-rem-nombre" className="admin-field rounded-lg" value={form.remitente_nombre || ''} onChange={set('remitente_nombre')} placeholder="Recursos Humanos" /></div>
            <div><Label htmlFor="emp-rem-email">Correo remitente</Label><Input id="emp-rem-email" type="email" className="admin-field rounded-lg" value={form.remitente_email || ''} onChange={set('remitente_email')} placeholder="no-reply@tuempresa.com" /><p className="mt-1 text-xs text-muted-foreground">Debe ser de un dominio verificado en el servicio de correo.</p></div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor="emp-color">Color principal</Label>
              <div className="flex items-center gap-2">
                <input id="emp-color" type="color" aria-label="Elegir color principal" className="h-11 w-14 cursor-pointer rounded-lg border bg-transparent" value={/^#[0-9a-fA-F]{6}$/.test(form.color_principal || '') ? form.color_principal! : '#1f6f5c'} onChange={set('color_principal')} />
                <Input className="admin-field w-32 rounded-lg font-mono" value={form.color_principal || ''} onChange={set('color_principal')} placeholder="#1F6F5C" maxLength={7} aria-label="Color principal en hexadecimal" />
              </div>
            </div>
            {form.color_principal && <Button type="button" variant="ghost" className="admin-touch rounded-lg" onClick={() => setForm((f) => ({ ...f, color_principal: '' }))}>Usar color neutro</Button>}
          </div>
          <div className="flex justify-end"><Button className="admin-touch rounded-lg" onClick={save} disabled={saving || loading}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Guardar ficha</Button></div>
        </CardContent>
      </Card>

      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <CardTitle>Logos</CardTitle>
          <CardDescription>PNG, JPG, WEBP o SVG de hasta 2 MB. Sin logo se muestra el nombre comercial en texto.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          <LogoField label="Logo para fondo claro" hint="Pantalla de ingreso, recibos y documentos." path={empresa.logo_claro_path} onUpload={uploadLogo('logo_claro_path')} onRemove={removeLogo('logo_claro_path')} />
          <LogoField label="Logo para fondo oscuro" hint="Menú lateral y tema oscuro. Si falta, se usa el claro." path={empresa.logo_oscuro_path} dark onUpload={uploadLogo('logo_oscuro_path')} onRemove={removeLogo('logo_oscuro_path')} />
        </CardContent>
      </Card>
    </div>
  );
}
