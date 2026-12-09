import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Camera, MapPin, CheckCircle, XCircle, AlertTriangle, Loader2, Smartphone } from 'lucide-react';

type PermissionStatus = 'checking' | 'granted' | 'denied' | 'prompt' | 'unavailable';

const PERMISSIONS_STORAGE_KEY = 'attendance_permissions_granted';

interface PermissionCheckScreenProps {
  onAllGranted: () => void;
  onCancel: () => void;
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isAndroid = () => /Android/.test(navigator.userAgent);

const PermissionCheckScreen = ({ onAllGranted, onCancel }: PermissionCheckScreenProps) => {
  const [cameraStatus, setCameraStatus] = useState<PermissionStatus>('checking');
  const [locationStatus, setLocationStatus] = useState<PermissionStatus>('checking');
  const [requesting, setRequesting] = useState(false);

  const checkPermissions = useCallback(async () => {
    // If previously granted and persisted, skip directly
    if (localStorage.getItem(PERMISSIONS_STORAGE_KEY) === 'true') {
      // Quick verify they're still granted via permissions API
      let stillGranted = true;
      try {
        if (navigator.permissions) {
          const [cam, geo] = await Promise.all([
            navigator.permissions.query({ name: 'camera' as PermissionName }),
            navigator.permissions.query({ name: 'geolocation' }),
          ]);
          if (cam.state === 'denied' || geo.state === 'denied') {
            stillGranted = false;
            localStorage.removeItem(PERMISSIONS_STORAGE_KEY);
          }
        }
      } catch {
        // permissions API not supported, trust localStorage
      }
      if (stillGranted) {
        setCameraStatus('granted');
        setLocationStatus('granted');
        onAllGranted();
        return;
      }
    }

    // Check camera
    try {
      if (navigator.permissions) {
        const cam = await navigator.permissions.query({ name: 'camera' as PermissionName });
        setCameraStatus(cam.state as PermissionStatus);
      } else {
        setCameraStatus('prompt');
      }
    } catch {
      setCameraStatus('prompt');
    }

    // Check geolocation
    try {
      if (navigator.permissions) {
        const geo = await navigator.permissions.query({ name: 'geolocation' });
        setLocationStatus(geo.state as PermissionStatus);
      } else if (navigator.geolocation) {
        setLocationStatus('prompt');
      } else {
        setLocationStatus('unavailable');
      }
    } catch {
      setLocationStatus('prompt');
    }
  }, [onAllGranted]);

  useEffect(() => {
    checkPermissions();
  }, [checkPermissions]);

  useEffect(() => {
    if (cameraStatus === 'granted' && locationStatus === 'granted') {
      localStorage.setItem(PERMISSIONS_STORAGE_KEY, 'true');
      onAllGranted();
    }
  }, [cameraStatus, locationStatus, onAllGranted]);

  const requestPermissions = async () => {
    setRequesting(true);

    // Request camera
    if (cameraStatus !== 'granted') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach(t => t.stop());
        setCameraStatus('granted');
      } catch {
        setCameraStatus('denied');
        setRequesting(false);
        return;
      }
    }

    // Request geolocation
    if (locationStatus !== 'granted') {
      try {
        await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 });
        });
        setLocationStatus('granted');
      } catch {
        setLocationStatus('denied');
      }
    }

    setRequesting(false);
  };

  const getStatusIcon = (status: PermissionStatus) => {
    switch (status) {
      case 'granted': return <CheckCircle className="h-5 w-5 text-primary" />;
      case 'denied': return <XCircle className="h-5 w-5 text-destructive" />;
      case 'checking': return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
      default: return <AlertTriangle className="h-5 w-5 text-amber-500" />;
    }
  };

  const getStatusText = (status: PermissionStatus) => {
    switch (status) {
      case 'granted': return 'Permitido';
      case 'denied': return 'Bloqueado';
      case 'checking': return 'Verificando...';
      case 'unavailable': return 'No disponible';
      default: return 'Pendiente';
    }
  };

  const anyDenied = cameraStatus === 'denied' || locationStatus === 'denied';
  const platform = isIOS() ? 'ios' : isAndroid() ? 'android' : 'other';

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-primary" />
          Verificación de permisos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Para registrar tu asistencia necesitamos acceso a la cámara y tu ubicación.
        </p>

        {/* Permission status list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
            <div className="flex items-center gap-3">
              <Camera className="h-5 w-5 text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">Cámara</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{getStatusText(cameraStatus)}</span>
              {getStatusIcon(cameraStatus)}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
            <div className="flex items-center gap-3">
              <MapPin className="h-5 w-5 text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">Ubicación</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{getStatusText(locationStatus)}</span>
              {getStatusIcon(locationStatus)}
            </div>
          </div>
        </div>

        {/* Denied instructions */}
        {anyDenied && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 p-4 space-y-2">
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Permisos bloqueados
            </p>
            {platform === 'ios' && (
              <div className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
                <p className="font-medium">iPhone / iPad:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Abre <strong>Ajustes</strong> → <strong>Safari</strong> (o tu navegador)</li>
                  <li>Busca <strong>Cámara</strong> y <strong>Ubicación</strong></li>
                  <li>Cambia a <strong>Permitir</strong></li>
                  <li>Regresa aquí y recarga la página</li>
                </ol>
                {locationStatus === 'denied' && (
                  <p className="mt-2">Para ubicación también: <strong>Ajustes</strong> → <strong>Privacidad</strong> → <strong>Localización</strong> → activa para tu navegador.</p>
                )}
              </div>
            )}
            {platform === 'android' && (
              <div className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
                <p className="font-medium">Android:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Toca el <strong>candado/ícono</strong> en la barra de direcciones</li>
                  <li>Busca <strong>Permisos</strong> o <strong>Configuración del sitio</strong></li>
                  <li>Activa <strong>Cámara</strong> y <strong>Ubicación</strong></li>
                  <li>Recarga la página</li>
                </ol>
                {locationStatus === 'denied' && (
                  <p className="mt-2">También verifica: <strong>Ajustes</strong> → <strong>Ubicación</strong> → asegúrate de que esté activada.</p>
                )}
              </div>
            )}
            {platform === 'other' && (
              <div className="text-xs text-amber-700 dark:text-amber-300">
                <p>Revisa la configuración de permisos de tu navegador para permitir el acceso a la cámara y ubicación en este sitio.</p>
              </div>
            )}
            <Button variant="outline" size="sm" className="w-full mt-2" onClick={() => window.location.reload()}>
              Recargar página
            </Button>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-col gap-2">
          {!anyDenied && (cameraStatus === 'prompt' || locationStatus === 'prompt') && (
            <Button onClick={requestPermissions} disabled={requesting} className="w-full">
              {requesting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Solicitando permisos...
                </>
              ) : (
                'Permitir acceso a cámara y ubicación'
              )}
            </Button>
          )}
          <Button variant="outline" onClick={onCancel} className="w-full">
            Cancelar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default PermissionCheckScreen;
