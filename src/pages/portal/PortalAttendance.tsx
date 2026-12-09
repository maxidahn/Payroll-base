import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Camera, LogIn, LogOut, MapPin, Clock, CheckCircle, XCircle, Loader2, Info, AlertTriangle } from 'lucide-react';
import PermissionCheckScreen from '@/components/portal/PermissionCheckScreen';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Html5Qrcode as Html5QrcodeType } from 'html5-qrcode';

const TOAST_ID = 'attendance-toast';

const PortalAttendanceInner = () => {
  const { user } = useAuth();
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [todayRecords, setTodayRecords] = useState<any[]>([]);
  const [monthRecords, setMonthRecords] = useState<any[]>([]);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [employeeName, setEmployeeName] = useState('');
  const [asistenciaRequerida, setAsistenciaRequerida] = useState<boolean | null>(null);
  const [defaultSchedule, setDefaultSchedule] = useState<{ hora_entrada?: string; hora_salida?: string }>({});
  const [perDaySchedule, setPerDaySchedule] = useState<Record<string, { entrada?: string; salida?: string; activo?: boolean }>>({});
  const [scheduleOverride, setScheduleOverride] = useState<{ hora_entrada?: string; hora_salida?: string; subtype?: string } | null>(null);
  const [showPermissionCheck, setShowPermissionCheck] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedAction, setSelectedAction] = useState<'entrada' | 'salida' | null>(null);
  const scannerRef = useRef<Html5QrcodeType | null>(null);
  const processingQrRef = useRef(false);

  const fetchEmployee = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('employees')
      .select('id, nombre, hora_entrada, hora_salida, asistencia_requerida, horarios_por_dia')
      .eq('auth_user_id', user.id)
      .single();
    if (data) {
      setEmployeeId(data.id);
      setEmployeeName(data.nombre);
      setAsistenciaRequerida((data as any).asistencia_requerida ?? true);
      // Resolve per-day schedule
      const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const mexicoNow = new Date(new Date().getTime() + (-6 * 60) * 60 * 1000);
      const dayOfWeek = DAY_MAP[mexicoNow.getDay()];
      const perDay = (data as any).horarios_por_dia as Record<string, { entrada: string; salida: string; activo?: boolean }> | null;
      setPerDaySchedule(perDay || {});
      const daySchedule = perDay?.[dayOfWeek];
      setDefaultSchedule({
        hora_entrada: daySchedule?.entrada || data.hora_entrada || undefined,
        hora_salida: daySchedule?.salida || data.hora_salida || undefined,
      });
    }
  }, [user]);

  const getMexicoToday = () => {
    const now = new Date();
    const mexicoTime = new Date(now.getTime() + (-6 * 60) * 60 * 1000);
    return mexicoTime.toISOString().split('T')[0];
  };

  const fetchTodayRecords = useCallback(async () => {
    if (!employeeId) return;
    const today = getMexicoToday();
    const { data } = await supabase
      .from('attendance_records')
      .select('*, sucursales(nombre)')
      .eq('employee_id', employeeId)
      .gte('recorded_at', `${today}T00:00:00-06:00`)
      .lte('recorded_at', `${today}T23:59:59-06:00`)
      .order('recorded_at', { ascending: true });
    setTodayRecords(data || []);
  }, [employeeId]);

  const fetchMonthRecords = useCallback(async () => {
    if (!employeeId) return;
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
    const { data } = await supabase
      .from('attendance_records')
      .select('*, sucursales(nombre)')
      .eq('employee_id', employeeId)
      .gte('recorded_at', `${firstDay}T00:00:00-06:00`)
      .lte('recorded_at', `${lastDay}T23:59:59-06:00`)
      .order('recorded_at', { ascending: false });
    setMonthRecords(data || []);
  }, [employeeId]);

  const fetchScheduleOverride = useCallback(async () => {
    if (!employeeId) return;
    const today = getMexicoToday();
    const { data } = await supabase
      .from('employee_requests')
      .select('details')
      .eq('employee_id', employeeId)
      .eq('type', 'schedule_change')
      .eq('status', 'aprobado');

    if (data) {
      for (const r of data) {
        const d = r.details as any;
        if (!d) continue;
        const matchesSingle = d.fecha === today;
        const matchesRange = d.fecha_inicio && today >= d.fecha_inicio && today <= (d.fecha_fin || d.fecha_inicio);
        if (matchesSingle || matchesRange) {
          setScheduleOverride({ hora_entrada: d.hora_entrada, hora_salida: d.hora_salida, subtype: d.subtype });
          return;
        }
      }
    }
    setScheduleOverride(null);
  }, [employeeId]);

  useEffect(() => { fetchEmployee(); }, [fetchEmployee]);
  useEffect(() => {
    if (employeeId) {
      fetchTodayRecords();
      fetchMonthRecords();
      fetchScheduleOverride();
    }
  }, [employeeId, fetchTodayRecords, fetchMonthRecords, fetchScheduleOverride]);

  const hasEntrada = todayRecords.some(r => r.type === 'entrada');
  const hasSalida = todayRecords.some(r => r.type === 'salida');

  const isComplete = hasEntrada && hasSalida;

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;

    if (scanner) {
      try {
        await scanner.stop();
      } catch { /* ignore */ }

      try {
        scanner.clear();
      } catch { /* ignore */ }

      scannerRef.current = null;
    }

    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, [stopScanner]);

  const handleQrScanned = useCallback(async (qrCode: string) => {
    if (processingQrRef.current) return;
    processingQrRef.current = true;
    setLoading(true);
    setErrorMessage(null);

    await stopScanner();

    try {
      // Wait for a GPS fix via watchPosition (poor first reads are common indoors/on WiFi).
      // Accept when accuracy ≤ 50m, or take the best reading after 25s.
      // If high-accuracy fails entirely, fall back to a low-accuracy single read.
      const getPosition = () => new Promise<GeolocationPosition>((resolve, reject) => {
        let best: GeolocationPosition | null = null;
        const watchId = navigator.geolocation.watchPosition(
          (pos) => {
            if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
            if (pos.coords.accuracy <= 50) {
              navigator.geolocation.clearWatch(watchId);
              clearTimeout(timer);
              resolve(pos);
            }
          },
          (err) => {
            navigator.geolocation.clearWatch(watchId);
            clearTimeout(timer);
            if (best) resolve(best); else reject(err);
          },
          { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 }
        );
        const timer = setTimeout(() => {
          navigator.geolocation.clearWatch(watchId);
          if (best) resolve(best);
          else reject(Object.assign(new Error('timeout'), { code: 3 }));
        }, 25000);
      });

      let position: GeolocationPosition;
      try {
        position = await getPosition();
      } catch (e: any) {
        // Fallback: single low-accuracy read (uses WiFi/cell, much more reliable indoors)
        position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            (err) => reject(err),
            { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 }
          );
        });
      }


      const { latitude, longitude, accuracy } = position.coords;

      const { data, error } = await supabase.functions.invoke('validate-attendance', {
        body: {
          qr_code: qrCode,
          latitude,
          longitude,
          accuracy,
          type: selectedAction,
        },
      });

      if (error) {
        const errorBody = typeof error === 'object' && 'context' in error
          ? await (error as any).context?.json?.() 
          : null;
        throw new Error(errorBody?.error || data?.error || 'Error al registrar asistencia');
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      toast.success(data.message || `${selectedAction === 'entrada' ? 'Entrada' : 'Salida'} registrada correctamente`, { id: TOAST_ID });
      setErrorMessage(null);
      setSelectedAction(null);
      fetchTodayRecords();
      fetchMonthRecords();
    } catch (err: any) {
      let msg: string;
      if (err.code === 1) {
        msg = 'Permiso de ubicación denegado. Activa la ubicación para registrar asistencia.';
      } else if (err.code === 2) {
        msg = 'No se pudo obtener tu ubicación. Intenta de nuevo.';
      } else if (err.code === 3) {
        msg = 'No se pudo obtener tu ubicación a tiempo. Sal al aire libre o acércate a una ventana, verifica que la ubicación del teléfono esté activada y vuelve a intentar.';
      } else {
        msg = err.message || 'Error al registrar asistencia';
      }
      toast.error(msg, { id: TOAST_ID });
      setErrorMessage(msg);
    } finally {
      setLoading(false);
      processingQrRef.current = false;
    }
  }, [selectedAction, fetchTodayRecords, fetchMonthRecords, stopScanner]);


  const startScanner = async () => {
    if (!selectedAction || loading) return;

    await stopScanner();
    setScanning(true);
    setErrorMessage(null);

    try {
      const scanner = new (await import('html5-qrcode')).Html5Qrcode('qr-reader');
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          void handleQrScanned(decodedText);
        },
        () => { /* ignore scan errors */ }
      );
    } catch (err) {
      scannerRef.current = null;
      toast.error('No se pudo acceder a la cámara. Verifica los permisos.', { id: TOAST_ID });
      setErrorMessage('No se pudo acceder a la cámara. Verifica los permisos.');
      setScanning(false);
    }
  };

  const handleScanButtonClick = () => {
    setShowPermissionCheck(true);
  };

  const handlePermissionsGranted = useCallback(() => {
    setShowPermissionCheck(false);
    startScanner();
  }, [startScanner]);

  const entradaRecord = todayRecords.find(r => r.type === 'entrada');
  const salidaRecord = todayRecords.find(r => r.type === 'salida');

  // If attendance is disabled for this employee
  if (asistenciaRequerida === false) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-foreground">Asistencia</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">Registro de entrada y salida</p>
        </div>
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle className="h-12 w-12 text-primary/30 mx-auto mb-3" />
            <p className="font-medium text-foreground">Chequeo de asistencia no requerido</p>
            <p className="text-sm text-muted-foreground mt-1">Tu puesto no requiere registrar entrada y salida por el momento.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold text-foreground">Asistencia</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">Registra tu entrada y salida escaneando el QR</p>
      </div>

      {/* Today's status */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Hoy — {format(new Date(), "EEEE d 'de' MMMM", { locale: es })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Personalized schedule greeting */}
          {(() => {
            const effectiveEntrada = scheduleOverride?.hora_entrada || defaultSchedule.hora_entrada;
            const effectiveSalida = scheduleOverride?.hora_salida || defaultSchedule.hora_salida;
            const isOverride = !!scheduleOverride;
            const firstName = employeeName.split(' ')[0];

            const formatTime = (t: string) => {
              const [h, m] = t.split(':').map(Number);
              const period = h < 12 ? 'AM' : 'PM';
              const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
              return `${h12}:${String(m).padStart(2, '0')} ${period}`;
            };

            return (
              <div className={`mb-3 rounded-lg p-3 flex gap-2 items-start ${isOverride ? 'bg-amber-500/10 border border-amber-500/20' : 'bg-primary/5 border border-primary/10'}`}>
                <Info className={`h-4 w-4 mt-0.5 shrink-0 ${isOverride ? 'text-amber-600' : 'text-primary'}`} />
                <div className="text-sm text-foreground space-y-0.5">
                  {!hasEntrada && effectiveEntrada && (
                    <p>
                      Hola <strong>{firstName}</strong>, hoy te esperamos a las <strong>{formatTime(effectiveEntrada)}</strong>
                      {isOverride && <span className="text-amber-600 font-medium"> (horario ajustado)</span>}
                    </p>
                  )}
                  {hasEntrada && !hasSalida && effectiveSalida && (
                    <p>
                      Hoy debes registrar tu salida luego de las <strong>{formatTime(effectiveSalida)}</strong>
                      {isOverride && scheduleOverride?.hora_salida && <span className="text-amber-600 font-medium"> (horario ajustado)</span>}
                      . ¡Que tengas buen día! 👋
                    </p>
                  )}
                  {hasEntrada && hasSalida && (
                    <p>¡Buen trabajo hoy, <strong>{firstName}</strong>! Tu asistencia está completa. 🎉</p>
                  )}
                  {!hasEntrada && !effectiveEntrada && (
                    <p>Hola <strong>{firstName}</strong>, registra tu entrada escaneando el QR de tu sucursal.</p>
                  )}
                </div>
              </div>
            );
          })()}
          {/* Late / Early departure warning */}
          {(() => {
            const isLate = entradaRecord?.is_late;
            const isEarly = salidaRecord?.is_early_departure;
            if (!isLate && !isEarly) return null;
            return (
              <div className="mb-3 rounded-lg p-3 flex gap-2 items-start bg-destructive/10 border border-destructive/20">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
                <div className="text-sm space-y-1">
                  {isLate && (
                    <p className="text-destructive font-medium">
                      ⚠️ Llegada tarde registrada hoy. Tu bono de puntualidad de este mes será descontado.
                    </p>
                  )}
                  {isEarly && (
                    <p className="text-destructive font-medium">
                      ⚠️ Salida anticipada registrada hoy. Tu bono de puntualidad de este mes será descontado.
                    </p>
                  )}
                  <p className="text-muted-foreground text-xs">
                    Si esto fue un error, contacta a un administrador para que lo resuelva antes del cierre de nómina.
                  </p>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            <div className={`flex items-center gap-3 p-3 rounded-lg border ${entradaRecord ? (entradaRecord.is_late ? 'bg-destructive/5 border-destructive/20' : 'bg-primary/5 border-primary/20') : 'bg-muted/50 border-border'}`}>
              <LogIn className={`h-5 w-5 ${entradaRecord ? (entradaRecord.is_late ? 'text-destructive' : 'text-primary') : 'text-muted-foreground'}`} />
              <div>
                <p className="text-xs text-muted-foreground">Entrada</p>
                <p className="font-semibold text-foreground">
                  {entradaRecord ? format(new Date(entradaRecord.recorded_at), 'HH:mm') : '--:--'}
                </p>
                {entradaRecord?.is_late && (
                  <p className="text-[10px] text-destructive font-medium">Tarde</p>
                )}
              </div>
              {entradaRecord && (
                entradaRecord.is_late
                  ? <AlertTriangle className="h-4 w-4 text-destructive ml-auto" />
                  : <CheckCircle className="h-4 w-4 text-primary ml-auto" />
              )}
            </div>
            <div className={`flex items-center gap-3 p-3 rounded-lg border ${salidaRecord ? (salidaRecord.is_early_departure ? 'bg-amber-500/5 border-amber-500/20' : 'bg-destructive/5 border-destructive/20') : 'bg-muted/50 border-border'}`}>
              <LogOut className={`h-5 w-5 ${salidaRecord ? 'text-destructive' : 'text-muted-foreground'}`} />
              <div>
                <p className="text-xs text-muted-foreground">Salida</p>
                <p className="font-semibold text-foreground">
                  {salidaRecord ? format(new Date(salidaRecord.recorded_at), 'HH:mm') : '--:--'}
                </p>
                {salidaRecord?.is_early_departure && (
                  <p className="text-[10px] text-amber-600 font-medium">Anticipada</p>
                )}
              </div>
              {salidaRecord && (
                salidaRecord.is_early_departure
                  ? <AlertTriangle className="h-4 w-4 text-amber-600 ml-auto" />
                  : <CheckCircle className="h-4 w-4 text-destructive ml-auto" />
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Horario semanal */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Mi horario semanal
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-1">
            {(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const).map((day) => {
              // Igual que validate-attendance: por-día si existe, si no el horario global
              const daySched = perDaySchedule?.[day];
              const entrada = daySched?.entrada || defaultSchedule.hora_entrada;
              const salida = daySched?.salida || defaultSchedule.hora_salida;
              const mexicoNow = new Date(new Date().getTime() + (-6 * 60) * 60 * 1000);
              const isToday = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][mexicoNow.getDay()] === day;
              return (
                <div
                  key={day}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${isToday ? 'bg-primary/10 font-medium' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    {day}
                    {isToday && <Badge variant="secondary" className="text-[10px] px-1.5 py-0">Hoy</Badge>}
                  </span>
                  {!entrada || !salida
                    ? <span className="text-muted-foreground">Descanso</span>
                    : <span>{entrada.slice(0, 5)} – {salida.slice(0, 5)}</span>}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>


      {/* Scanner */}
      <Card>
        <CardContent className="pt-6">
          {!isComplete ? (
            <div className="space-y-4">
              {/* Error state with retry */}
              {errorMessage && !scanning && !loading && !showPermissionCheck && (
                <div className="flex flex-col items-center gap-3 py-4">
                  <XCircle className="h-8 w-8 text-destructive" />
                  <p className="text-sm text-destructive text-center font-medium">{errorMessage}</p>
                  <Button
                    onClick={() => { setErrorMessage(null); setSelectedAction(null); }}
                    className="w-full h-12 gap-2 text-sm sm:text-base px-3 sm:px-4"
                    variant="outline"
                  >
                    <span className="truncate">Volver a intentar</span>
                  </Button>
                </div>
              )}

              {/* Two explicit action buttons */}
              {!scanning && !loading && !showPermissionCheck && !errorMessage && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button
                    onClick={() => { setSelectedAction('entrada'); handleScanButtonClick(); }}
                    disabled={hasEntrada}
                    className="h-16 text-base gap-2 bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                    size="lg"
                  >
                    <span className="text-2xl" aria-hidden>🟢</span>
                    <LogIn className="h-5 w-5 shrink-0" />
                    <span className="font-semibold">{hasEntrada ? 'Llegada registrada' : 'Llegada'}</span>
                  </Button>
                  <Button
                    onClick={() => { setSelectedAction('salida'); handleScanButtonClick(); }}
                    disabled={!hasEntrada || hasSalida}
                    className="h-16 text-base gap-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground disabled:opacity-50"
                    size="lg"
                  >
                    <span className="text-2xl" aria-hidden>🔴</span>
                    <LogOut className="h-5 w-5 shrink-0" />
                    <span className="font-semibold">{hasSalida ? 'Salida registrada' : 'Salida'}</span>
                  </Button>
                </div>
              )}

              {showPermissionCheck && !scanning && !loading && (
                <PermissionCheckScreen
                  onAllGranted={handlePermissionsGranted}
                  onCancel={() => { setShowPermissionCheck(false); setErrorMessage(null); setSelectedAction(null); }}
                />
              )}

              {loading && (
                <div className="flex flex-col items-center gap-3 py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">Validando ubicación y registrando...</p>
                </div>
              )}

              <div id="qr-reader" className={`w-full max-w-sm mx-auto rounded-lg overflow-hidden ${scanning ? '' : 'hidden'}`} />

              {scanning && !loading && (
                <>
                  <p className="text-center text-sm font-medium text-foreground">
                    Escaneando QR para registrar <strong>{selectedAction === 'entrada' ? 'Llegada' : 'Salida'}</strong>
                  </p>
                  <Button variant="outline" onClick={() => { void stopScanner(); setSelectedAction(null); }} className="w-full">
                    Cancelar escaneo
                  </Button>
                </>
              )}

              <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center">
                <MapPin className="h-3 w-3" />
                Se validará tu ubicación GPS automáticamente
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <CheckCircle className="h-10 w-10 text-primary" />
              <p className="font-medium text-foreground">¡Asistencia completa hoy!</p>
              <p className="text-sm text-muted-foreground">Ya registraste tu entrada y salida</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Month history */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Historial del mes</CardTitle>
        </CardHeader>
        <CardContent>
          {monthRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Sin registros este mes</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {monthRecords.map((record) => (
                 <div key={record.id} className={`py-2 px-2 sm:px-3 rounded-lg border ${record.type === 'ausencia' ? 'bg-destructive/10 border-l-2 border-l-destructive border-destructive/20' : record.is_late || record.is_early_departure ? 'bg-destructive/5 border-l-2 border-l-destructive border-destructive/15' : 'bg-muted/30 border-border'}`}>
                   <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {record.type === 'ausencia' ? (
                        <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                      ) : record.type === 'entrada' ? (
                        <LogIn className={`h-4 w-4 shrink-0 ${record.is_late ? 'text-destructive' : 'text-primary'}`} />
                      ) : (
                        <LogOut className={`h-4 w-4 shrink-0 ${record.is_early_departure ? 'text-amber-600' : 'text-destructive'}`} />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {format(new Date(record.recorded_at), "EEE d MMM", { locale: es })}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {record.type === 'ausencia' ? 'Sin asistencia' : record.sucursales?.nombre}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {record.type === 'ausencia' ? (
                        <Badge variant="destructive" className="text-[10px]">Ausencia</Badge>
                      ) : (
                        <>
                          <span className="text-sm font-mono text-foreground">
                            {format(new Date(record.recorded_at), 'HH:mm')}
                          </span>
                          <Badge variant={record.type === 'entrada' ? 'default' : 'destructive'} className="text-[10px]">
                            {record.type === 'entrada' ? 'E' : 'S'}
                          </Badge>
                          {record.verified ? (
                            <CheckCircle className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-destructive" />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {(record.is_late || record.is_early_departure) && (
                    <div className="flex gap-1 mt-1 ml-6">
                      {record.is_late && (
                        <Badge variant="destructive" className="text-[9px] px-1.5 h-4">Tarde</Badge>
                      )}
                      {record.is_early_departure && (
                        <Badge className="bg-amber-500 text-white border-0 text-[9px] px-1.5 h-4">Anticipada</Badge>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

const PortalAttendance = () => {
  const { isAdmin, isHR } = useAuth();
  if (isAdmin || isHR) {
    return <div className="py-20 text-center text-muted-foreground">Los administradores no registran asistencia.</div>;
  }
  return <PortalAttendanceInner />;
};

export default PortalAttendance;
