import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Smartphone, Share, PlusSquare, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { empresaActual, logoClaroUrl, nombreEmpresa, useEmpresa } from '@/lib/empresa';

type Portal = 'admin' | 'portal';

const MANIFESTS: Record<Portal, string> = {
  admin: '/manifest.json',
  portal: '/manifest-portal.json',
};

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BIPEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
  });
}

const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isIOSSafari = () => isIOS() && !/CriOS|FxiOS|EdgiOS|GSA/.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

/**
 * Manifest de la app instalable. Con la ficha «Empresa» cargada se arma en el momento con su nombre
 * y logo (el nombre que ve el empleado en su celular); sin ficha se usa el manifest neutro de /public.
 */
export function setPortalManifest(portal: Portal) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) return;
  const e = empresaActual();
  if (!e.nombre_comercial.trim()) {
    if (!link.href.endsWith(MANIFESTS[portal])) link.href = MANIFESTS[portal];
    return;
  }
  const origin = window.location.origin;
  const start = portal === 'portal' ? '/portal' : '/';
  const logo = logoClaroUrl(e);
  const icons = logo
    ? [{ src: logo, sizes: '512x512', type: 'image/png', purpose: 'any' }]
    : [{ src: `${origin}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: `${origin}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' }];
  const nombre = nombreEmpresa(e);
  const manifest = {
    name: portal === 'portal' ? `${nombre} · Portal` : nombre,
    short_name: nombre.slice(0, 12),
    description: 'Nómina y portal del empleado',
    start_url: `${origin}${start}`, scope: `${origin}${start}`, id: start,
    display: 'standalone', orientation: 'portrait-primary', lang: 'es-MX',
    theme_color: e.color_principal || '#1f2937', background_color: '#ffffff', icons,
  };
  link.href = `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}`;
}

export default function InstallAppButton({ portal, variant = 'card' }: { portal: Portal; variant?: 'card' | 'home' }) {
  const [installed, setInstalled] = useState(false);
  const [iosOpen, setIosOpen] = useState(false);
  const [, force] = useState(0);
  const { empresa } = useEmpresa();

  useEffect(() => {
    setPortalManifest(portal);
    setInstalled(isStandalone());
    const onPrompt = () => force((n) => n + 1);
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [portal, empresa]);

  const handleClick = async () => {
    if (isIOS()) return setIosOpen(true);
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === 'accepted') setInstalled(true);
      return;
    }
    toast.info('Abre el menú ⋮ del navegador y elige "Agregar a pantalla de inicio" o "Instalar app".');
  };

  const iosDialog = (
      <Dialog open={iosOpen} onOpenChange={setIosOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Agregar a pantalla de inicio</DialogTitle>
            <DialogDescription>En iPhone se hace en 3 pasos:</DialogDescription>
          </DialogHeader>
          {!isIOSSafari() && (
            <p className="text-sm rounded-lg bg-warm/10 text-foreground p-3">
              Primero abre esta página en <strong>Safari</strong>; otros navegadores no lo permiten.
            </p>
          )}
          <ol className="space-y-3 text-sm">
            <li className="flex items-center gap-3"><Share className="h-5 w-5 text-primary shrink-0" /> 1. Toca el botón <strong>Compartir</strong> (abajo o arriba).</li>
            <li className="flex items-center gap-3"><PlusSquare className="h-5 w-5 text-primary shrink-0" /> 2. Elige <strong>Agregar a pantalla de inicio</strong>.</li>
            <li className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-primary shrink-0" /> 3. Toca <strong>Agregar</strong>.</li>
          </ol>
          <Button onClick={() => setIosOpen(false)} className="min-h-[44px]">Cerrar</Button>
        </DialogContent>
      </Dialog>
  );

  const androidClick = async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === 'accepted') setInstalled(true);
      return;
    }
    toast.info('En Chrome abre el menú ⋮ y elige "Instalar app" o "Agregar a pantalla de inicio".');
  };

  if (variant === 'home') {
    if (installed) return null;
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10"><Smartphone className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="font-semibold text-foreground">Agrega el ícono a tu celular</p>
              <p className="text-sm text-muted-foreground">Abre la app directo desde la pantalla de inicio.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" onClick={() => setIosOpen(true)} className="min-h-[44px] rounded-lg">iPhone (iOS)</Button>
            <Button onClick={androidClick} className="min-h-[44px] rounded-lg">Android</Button>
          </div>
        </CardContent>
        {iosDialog}
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="flex flex-col sm:flex-row sm:items-center gap-3 pt-6">
        <div className="flex items-center gap-3 flex-1">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Smartphone className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-foreground">Ícono en tu celular</p>
            <p className="text-sm text-muted-foreground">Abre la app directo desde la pantalla de inicio.</p>
          </div>
        </div>
        {installed ? (
          <span className="flex items-center gap-1.5 text-sm text-primary font-medium">
            <CheckCircle2 className="h-4 w-4" /> Ya está en tu pantalla de inicio
          </span>
        ) : (
          <Button onClick={handleClick} className="min-h-[44px]">Agregar ícono al celular</Button>
        )}
      </CardContent>

      {iosDialog}
    </Card>
  );
}
