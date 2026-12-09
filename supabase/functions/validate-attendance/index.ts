import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } },
    });
    // Service role client for updating payroll (bypasses RLS)
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { qr_code, latitude, longitude, accuracy, type } = await req.json();

    if (!qr_code || latitude == null || longitude == null || !type) {
      return new Response(JSON.stringify({ error: 'Faltan datos requeridos' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['entrada', 'salida'].includes(type)) {
      return new Response(JSON.stringify({ error: 'Tipo inválido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get employee record with schedule
    const { data: employee, error: empError } = await supabase
      .from('employees')
      .select('id, sucursal, hora_entrada, hora_salida, bono_puntualidad, asistencia_requerida, horarios_por_dia')
      .eq('auth_user_id', user.id)
      .single();

    if (empError || !employee) {
      return new Response(JSON.stringify({ error: 'Empleado no encontrado' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate QR code matches a branch
    const { data: sucursal, error: sucError } = await supabase
      .from('sucursales')
      .select('id, nombre, latitud, longitud, radio_metros, qr_code')
      .eq('qr_code', qr_code)
      .single();

    if (sucError || !sucursal) {
      return new Response(JSON.stringify({ error: 'Código QR no válido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (sucursal.latitud == null || sucursal.longitud == null) {
      return new Response(JSON.stringify({ error: 'La sucursal no tiene coordenadas configuradas' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const distance = haversineDistance(
      latitude, longitude,
      Number(sucursal.latitud), Number(sucursal.longitud)
    );

    const radioPermitido = sucursal.radio_metros || 150;
    // Account for GPS accuracy buffer (cap at 100m to prevent abuse with fake low accuracy)
    const accuracyBuffer = Math.min(Number(accuracy) || 0, 100);
    const verified = (distance - accuracyBuffer) <= radioPermitido;

    if (!verified) {
      // Log suspicious attempt before rejecting
      await supabaseAdmin
        .from('suspicious_attendance_logs')
        .insert({
          employee_id: employee.id,
          sucursal_id: sucursal.id,
          latitude,
          longitude,
          distance_meters: Math.round(distance),
          max_distance_meters: radioPermitido,
          attempted_type: type,
        });

      console.log(`⚠️ Suspicious attendance attempt: employee ${employee.id}, distance ${Math.round(distance)}m (max ${radioPermitido}m)`);

      return new Response(JSON.stringify({
        error: `No estás dentro del rango de la sucursal. Distancia: ${Math.round(distance)}m, máximo permitido: ${radioPermitido}m`,
        distance: Math.round(distance),
        max_distance: radioPermitido,
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check for duplicate today (use Mexico timezone for date)
    const nowUtc = new Date();
    const mexicoOffset = -6 * 60; // UTC-6 (CST)
    const mexicoTime = new Date(nowUtc.getTime() + mexicoOffset * 60 * 1000);
    const today = mexicoTime.toISOString().split('T')[0];

    // Check if today is a holiday — disable late/early detection
    const { data: todayHoliday } = await supabaseAdmin
      .from('holidays')
      .select('id')
      .eq('fecha', today)
      .maybeSingle();
    const isTodayHoliday = !!todayHoliday;

    // Resolve per-day schedule
    const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const dayOfWeek = DAY_MAP[mexicoTime.getDay()];
    const perDaySchedule = employee.horarios_por_dia as Record<string, { entrada: string; salida: string }> | null;
    const daySchedule = perDaySchedule?.[dayOfWeek];
    // Use per-day schedule if available, else fall back to global
    const baseEntrada = daySchedule?.entrada || employee.hora_entrada;
    const baseSalida = daySchedule?.salida || employee.hora_salida;
    const { data: existing } = await supabase
      .from('attendance_records')
      .select('id, type')
      .eq('employee_id', employee.id)
      .eq('type', type)
      .gte('recorded_at', `${today}T00:00:00-06:00`)
      .lte('recorded_at', `${today}T23:59:59-06:00`);

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ error: `Ya registraste tu ${type} hoy` }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch tolerance setting (must be before early departure and late checks)
    let toleranciaMinutos = 15;
    const { data: tolConfig } = await supabaseAdmin
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'tolerancia_entrada_minutos')
      .single();
    if (tolConfig?.valor) {
      toleranciaMinutos = parseInt(tolConfig.valor, 10) || 15;
    }

    // Determine if early departure (only for 'salida' and if asistencia_requerida)
    let isEarlyDeparture = false;
    let earlyMessage = '';
    if (type === 'salida' && baseSalida && employee.asistencia_requerida && !isTodayHoliday) {
      const now = mexicoTime;
      let effectiveSalida = baseSalida;

      // Check for approved schedule change for today
      const { data: allSalidaOverrides } = await supabaseAdmin
        .from('employee_requests')
        .select('details')
        .eq('employee_id', employee.id)
        .eq('type', 'schedule_change')
        .eq('status', 'aprobado');

      if (allSalidaOverrides) {
        for (const override of allSalidaOverrides) {
          const d = override.details;
          if (!d) continue;
          const matchesSingleDate = d.fecha === today;
          const matchesRange = d.fecha_inicio && today >= d.fecha_inicio && today <= (d.fecha_fin || d.fecha_inicio);
          if ((matchesSingleDate || matchesRange) && d.hora_salida) {
            effectiveSalida = d.hora_salida;
            console.log(`Schedule override (salida) applied: ${effectiveSalida} (original: ${employee.hora_salida})`);
            break;
          }
        }
      }

      const [schedH, schedM] = effectiveSalida.split(':').map(Number);
      const scheduledExit = new Date(now);
      scheduledExit.setHours(schedH, schedM, 0, 0);

      // Use same tolerance for early departure
      const toleranceMs = toleranciaMinutos * 60 * 1000;

      if (now.getTime() < scheduledExit.getTime() - toleranceMs) {
        isEarlyDeparture = true;
        const diffMin = Math.round((scheduledExit.getTime() - now.getTime()) / 60000);
        earlyMessage = `Saliste ${diffMin} minutos antes de tu hora.`;
      }
    }

    if (type === 'salida') {
      const { data: entradaHoy } = await supabase
        .from('attendance_records')
        .select('id')
        .eq('employee_id', employee.id)
        .eq('type', 'entrada')
        .gte('recorded_at', `${today}T00:00:00-06:00`)
        .lte('recorded_at', `${today}T23:59:59-06:00`);

      if (!entradaHoy || entradaHoy.length === 0) {
        return new Response(JSON.stringify({
          error: 'No puedes registrar salida sin haber registrado entrada hoy',
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Determine if late (only for 'entrada' and if asistencia_requerida)
    let isLate = false;
    let lateMessage = '';
    if (type === 'entrada' && baseEntrada && employee.asistencia_requerida && !isTodayHoliday) {
      const now = mexicoTime;
      let effectiveEntrada = baseEntrada;

      // Check for approved schedule change for today
      const { data: allOverrides } = await supabaseAdmin
        .from('employee_requests')
        .select('details')
        .eq('employee_id', employee.id)
        .eq('type', 'schedule_change')
        .eq('status', 'aprobado');

      if (allOverrides) {
        for (const override of allOverrides) {
          const d = override.details;
          if (!d) continue;

          // Support both old single-date field and new range fields
          const matchesSingleDate = d.fecha === today;
          const matchesRange = d.fecha_inicio && today >= d.fecha_inicio && today <= (d.fecha_fin || d.fecha_inicio);

          if ((matchesSingleDate || matchesRange) && d.hora_entrada) {
            effectiveEntrada = d.hora_entrada;
            console.log(`Schedule override applied: ${effectiveEntrada} (original: ${employee.hora_entrada})`);
            break;
          }
        }
      }

      const [schedH, schedM] = effectiveEntrada.split(':').map(Number);
      const scheduledTime = new Date(now);
      scheduledTime.setHours(schedH, schedM, 0, 0);

      // Add tolerance
      const toleranceMs = toleranciaMinutos * 60 * 1000;

      if (now.getTime() > scheduledTime.getTime() + toleranceMs) {
        isLate = true;
        const diffMin = Math.round((now.getTime() - scheduledTime.getTime()) / 60000);
        lateMessage = `Llegaste ${diffMin} minutos tarde.`;
      }
    }

    // Insert attendance record
    const { data: record, error: insertError } = await supabase
      .from('attendance_records')
      .insert({
        employee_id: employee.id,
        sucursal_id: sucursal.id,
        type,
        latitude,
        longitude,
        distance_meters: Math.round(distance),
        verified: true,
        is_late: isLate,
        is_early_departure: isEarlyDeparture,
      })
      .select()
      .single();

    if (insertError) {
      return new Response(JSON.stringify({ error: 'Error al registrar asistencia', details: insertError.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // If late arrival, auto-exclude punctuality bonus for the current month's payrolls
    let bonusExcluded = false;
    if (isLate && employee.bono_puntualidad && employee.bono_puntualidad > 0) {
      // Find current month's unpaid Q2 payrolls (bonuses are paid in Q2)
      const currentMonth = now => {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
      };
      const monthPrefix = currentMonth(new Date());

      // Get all unpaid payrolls for this month where bono_puntualidad is not yet excluded
      const { data: payrolls } = await supabaseAdmin
        .from('payroll')
        .select('id, periodo, bono_puntualidad_excluido')
        .eq('employee_id', employee.id)
        .eq('pagado', false)
        .like('periodo', `${monthPrefix}%`)
        .eq('bono_puntualidad_excluido', false)
        .eq('bono_puntualidad_override_manual', false);

      if (payrolls && payrolls.length > 0) {
        // Exclude punctuality bonus with 100% discount
        for (const p of payrolls) {
          await supabaseAdmin
            .from('payroll')
            .update({
              bono_puntualidad_excluido: true,
              bono_puntualidad_descuento_pct: 100,
              bono_puntualidad_comentario: `Descuento automático por llegada tarde el ${today}`,
            })
            .eq('id', p.id);
        }
        bonusExcluded = true;
      }
    }

    const message = type === 'entrada'
      ? isLate
        ? `Entrada registrada. ${lateMessage}${bonusExcluded ? ' Se descontó el bono de puntualidad de este mes.' : ''}`
        : '¡Entrada registrada a tiempo!'
      : isEarlyDeparture
        ? `Salida registrada. ${earlyMessage}`
        : '¡Salida registrada!';

    return new Response(JSON.stringify({
      success: true,
      message,
      record,
      distance: Math.round(distance),
      sucursal: sucursal.nombre,
      is_late: isLate,
      is_early_departure: isEarlyDeparture,
      bonus_excluded: bonusExcluded,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Error interno', details: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
