import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2, Camera, X, Heart } from 'lucide-react';
import EmpresaLogo from '@/components/brand/EmpresaLogo';
import { sitioPublico } from '@/lib/empresa';
import { toast } from 'sonner';
import { PageHeader } from '@/components/admin/PageHeader';
import '@/styles/customerVisual.css';

const MAX_COMENTARIO = 500;
const MAX_IMG_SIZE_MB = 5;

const schema = z.object({
  nombre: z.string().trim().max(100).optional().or(z.literal('')),
  telefono: z.string().trim().max(30).optional().or(z.literal('')),
  comentario: z.string().trim().min(1, 'Escribe un comentario').max(MAX_COMENTARIO, 'Máx 500 caracteres'),
});

const compressImage = (file: File, maxSide = 1600, quality = 0.82): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen inválida'));
      img.onload = () => {
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas no disponible'));
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen'))),
          'image/jpeg',
          quality,
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });

export default function PublicFeedback() {
  const { sucursalId } = useParams<{ sucursalId: string }>();
  const [sucursales, setSucursales] = useState<{ id: string; nombre: string }[]>([]);
  const [sucursalSeleccionada, setSucursalSeleccionada] = useState<string>('');
  const [loadingSuc, setLoadingSuc] = useState(true);

  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [comentario, setComentario] = useState('');
  const [imagen, setImagen] = useState<File | null>(null);
  const [imgPreview, setImgPreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .rpc('public_feedback_branches');
      const list = data || [];
      setSucursales(list);
      // Preselect from URL if matches an active branch
      if (sucursalId && list.some((s) => s.id === sucursalId)) {
        setSucursalSeleccionada(sucursalId);
      } else if (list.length === 1) {
        setSucursalSeleccionada(list[0].id);
      }
      setLoadingSuc(false);
    })();
  }, [sucursalId]);

  const sucursalNombre = sucursales.find((s) => s.id === sucursalSeleccionada)?.nombre || '';


  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast.error('Solo se aceptan imágenes');
      return;
    }
    if (file.size > MAX_IMG_SIZE_MB * 1024 * 1024 * 4) {
      toast.error(`La imagen es muy grande (máx ${MAX_IMG_SIZE_MB * 4}MB antes de comprimir)`);
      return;
    }
    setImagen(file);
    setImgPreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setImagen(null);
    if (imgPreview) URL.revokeObjectURL(imgPreview);
    setImgPreview(null);
  };

  const handleReset = () => {
    setNombre('');
    setTelefono('');
    setComentario('');
    removeImage();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!sucursalSeleccionada) {
      toast.error('Selecciona una sucursal');
      return;
    }

    const parsed = schema.safeParse({ nombre, telefono, comentario });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Datos inválidos');
      return;
    }

    setSubmitting(true);
    try {
      let imagen_url: string | null = null;
      if (imagen) {
        const blob = await compressImage(imagen);
        const path = `${sucursalSeleccionada}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from('feedback_images')
          .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
        if (upErr) throw upErr;
        imagen_url = path;
      }

      const { error } = await supabase.from('feedback_comments').insert({
        nombre: nombre.trim() || null,
        telefono: telefono.trim() || null,
        sucursal: sucursalNombre,
        comentario: comentario.trim(),
        imagen_url,
      });
      if (error) throw error;

      setSuccess(true);
      handleReset();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'No se pudo enviar tu comentario');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingSuc) {
    return (
      <div className="customer-visual min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (sucursales.length === 0) {
    return (
      <div className="customer-visual min-h-screen flex items-center justify-center px-6 bg-background text-center">
        <div>
          <EmpresaLogo className="mx-auto mb-4 justify-center" imgClassName="h-10" />
          <PageHeader title="No hay sucursales disponibles" />
          <p className="text-sm text-muted-foreground mt-2">Intenta de nuevo más tarde.</p>
        </div>
      </div>
    );
  }


  const restantes = MAX_COMENTARIO - comentario.length;

  return (
    <div
      className="customer-visual min-h-screen bg-background px-4 py-8"
      style={{ paddingTop: 'max(2rem, env(safe-area-inset-top))', paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
    >
      <div className="max-w-md mx-auto">
        <div className="text-center mb-6">
          <EmpresaLogo className="mx-auto mb-3 justify-center" imgClassName="h-12" />
          <PageHeader title="¿Cómo te atendimos hoy?" description="Tus comentarios llegan directo a los dueños" />
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-xl p-5 space-y-4 shadow-elev-sm">
          <div className="space-y-1.5">
            <Label htmlFor="sucursal">Sucursal</Label>
            <Select value={sucursalSeleccionada} onValueChange={setSucursalSeleccionada}>
              <SelectTrigger className="max-lg:min-h-11 max-lg:text-base" id="sucursal">
                <SelectValue placeholder="Selecciona una sucursal" />
              </SelectTrigger>
              <SelectContent className="customer-overlay">
                {sucursales.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Input className="max-lg:min-h-11 max-lg:text-base"
              id="nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={100}
              placeholder="¿Cómo te llamas?"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="telefono">WhatsApp <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Input className="max-lg:min-h-11 max-lg:text-base"
              id="telefono"
              type="tel"
              inputMode="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              maxLength={30}
              placeholder="10 dígitos"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="comentario">Tu comentario</Label>
            <Textarea className="max-lg:text-base"
              id="comentario"
              value={comentario}
              onChange={(e) => setComentario(e.target.value.slice(0, MAX_COMENTARIO))}
              rows={5}
              required
              placeholder="Cuéntanos cómo fue tu experiencia..."
            />
            <p className={`text-xs text-right ${restantes < 30 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {restantes} caracteres restantes
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Foto <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            {imgPreview ? (
              <div className="relative inline-block">
                <img src={imgPreview} alt="Vista previa" className="max-h-48 rounded-lg border border-border" />
                <Button variant="outline" size="icon"
                  type="button"
                  onClick={removeImage}
                  className="max-lg:min-h-11 absolute top-2 right-2 min-h-11 min-w-11 bg-background border border-border rounded-lg shadow-elev-lg"
                  aria-label="Quitar imagen"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 w-full h-24 rounded-lg border-2 border-dashed border-border text-sm text-muted-foreground cursor-pointer hover:bg-accent/40 transition-colors">
                <Camera className="h-5 w-5" />
                <span>Tomar foto o elegir</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleImage}
                />
              </label>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="max-lg:min-h-11 flex-1" onClick={handleReset} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" className="max-lg:min-h-11 flex-1" disabled={submitting || comentario.trim().length === 0 || !sucursalSeleccionada}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar'}
            </Button>
          </div>
        </form>

        {sitioPublico() && <p className="text-[11px] text-center text-muted-foreground mt-6">
          {sitioPublico()}
        </p>}
      </div>

      <Dialog open={success} onOpenChange={setSuccess}>
        <DialogContent className="customer-overlay sm:max-w-sm text-center border border-border shadow-elev-lg p-0 overflow-hidden rounded-xl">
          <div className="bg-card p-6">
            <div className="mx-auto h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mb-5">
              <Heart className="h-10 w-10 text-primary" fill="currentColor" />
            </div>
            <DialogHeader className="space-y-3">
              <DialogTitle className="text-center text-2xl font-bold text-foreground">
                ¡Gracias por tus comentarios!
              </DialogTitle>
              <DialogDescription className="text-center text-muted-foreground text-base leading-relaxed">
                Lo vamos a leer para seguir mejorando.
              </DialogDescription>
            </DialogHeader>
            <Button
              onClick={() => setSuccess(false)}
              className="max-lg:min-h-11 mt-6 w-full rounded-lg px-8 min-h-11 text-base"
            >
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
