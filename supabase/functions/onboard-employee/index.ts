import { requireInternal } from '../_shared/internalAuth.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Verify admin via JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Unauthorized');
    const token = authHeader.replace('Bearer ', '');
    
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !user) throw new Error('Unauthorized');

    const { data: roleData } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['admin', 'hr'])
      .maybeSingle();

    if (!roleData) throw new Error('Unauthorized: Admin/HR access required');

    const {
      nombre, apellido, email, password,
      puesto, sucursal, salario_mensual,
      tipo_contratacion, fecha_ingreso, fecha_fin_contrato, employee_number,
      bono_productividad, bono_puntualidad, propinas_promedio,
      bono_ventas, bono_ventas_porcentaje,
      hora_entrada, hora_salida, horario, horarios_por_dia,
      sin_nomina, puede_comprar_insumos, puede_pedir_insumos,
    } = await req.json();

    // Validate required fields
    if (!nombre?.trim()) throw new Error('El nombre es requerido');
    if (!email?.trim()) throw new Error('El email es requerido');
    if (!password) throw new Error('La contraseña es requerida');
    if (!puesto?.trim()) throw new Error('El puesto es requerido');
    if (!sucursal?.trim()) throw new Error('La sucursal es requerida');
    if (!sin_nomina && (salario_mensual == null || Number(salario_mensual) <= 0)) throw new Error('El salario mensual debe ser mayor a 0');

    // Validate sucursal exists and is active
    const { data: sucRow, error: sucErr } = await supabaseAdmin
      .from('sucursales')
      .select('nombre, activo')
      .eq('nombre', sucursal.trim())
      .maybeSingle();
    if (sucErr) throw new Error('No se pudo validar la sucursal');
    if (!sucRow) throw new Error(`La sucursal "${sucursal.trim()}" no existe`);
    if (!sucRow.activo) throw new Error(`La sucursal "${sucursal.trim()}" está desactivada`);


    // Validate password policy
    if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasNumberOrSpecial = /[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password);
    if (!(hasUpper && hasLower && hasNumberOrSpecial)) {
      throw new Error('La contraseña debe incluir mayúsculas, minúsculas y un número o carácter especial');
    }

    // Step 1: Create auth user (or reuse orphaned one)
    let userId: string;
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createError) {
      const msg = (createError.message || '').toLowerCase();
      const alreadyExists = msg.includes('already been registered') || msg.includes('already registered') || msg.includes('already exists') || msg.includes('duplicate');
      if (!alreadyExists) throw createError;

      // Email already exists in auth — check if it's orphaned (no employee linked)
      let existingUserId: string | null = null;
      let page = 1;
      while (page <= 20 && !existingUserId) {
        const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
        if (listErr) break;
        const found = list?.users?.find((u: any) => (u.email || '').toLowerCase() === email.toLowerCase());
        if (found) { existingUserId = found.id; break; }
        if (!list?.users || list.users.length < 200) break;
        page++;
      }

      if (!existingUserId) {
        throw new Error('Este correo ya está registrado en el sistema. Usa otro correo.');
      }

      // Check if linked to an employee
      const { data: linkedEmp } = await supabaseAdmin
        .from('employees')
        .select('id, nombre, apellido')
        .eq('auth_user_id', existingUserId)
        .maybeSingle();

      if (linkedEmp) {
        throw new Error(`Este correo ya está asignado al empleado ${linkedEmp.nombre} ${linkedEmp.apellido || ''}. Usa otro correo.`);
      }

      // Orphan auth user — reuse it and update password
      await supabaseAdmin.auth.admin.updateUserById(existingUserId, { password, email_confirm: true });
      userId = existingUserId;
    } else {
      userId = newUser.user.id;
    }

    // Step 2: Assign employee role (ignore if already exists)
    const { error: roleError } = await supabaseAdmin
      .from('user_roles')
      .upsert({ user_id: userId, role: 'employee' }, { onConflict: 'user_id,role', ignoreDuplicates: true });

    if (roleError && !(roleError.message || '').toLowerCase().includes('duplicate')) {
      throw roleError;
    }

    // Step 3: Create employee record
    const employeeData: Record<string, any> = {
      nombre: nombre.trim(),
      apellido: apellido?.trim() || null,
      email: email.trim(),
      puesto: puesto.trim(),
      sucursal: sucursal.trim(),
      salario_mensual: Number(salario_mensual) || 0,
      sin_nomina: !!sin_nomina,
      puede_comprar_insumos: !!puede_comprar_insumos,
      puede_pedir_insumos: !!puede_pedir_insumos,
      auth_user_id: userId,
      fecha_ingreso: fecha_ingreso || new Date().toISOString().split('T')[0],
      tipo_contratacion: tipo_contratacion || 'tiempo completo',
      activo: true,
      portal_blocked: false,
    };

    if (employee_number != null) employeeData.employee_number = Number(employee_number);
    if (bono_productividad != null) employeeData.bono_productividad = Number(bono_productividad);
    if (bono_puntualidad != null) employeeData.bono_puntualidad = Number(bono_puntualidad);
    if (propinas_promedio != null) employeeData.propinas_promedio = Number(propinas_promedio);
    if (bono_ventas != null) employeeData.bono_ventas = bono_ventas;
    if (bono_ventas_porcentaje != null) employeeData.bono_ventas_porcentaje = Number(bono_ventas_porcentaje);
    if (hora_entrada) employeeData.hora_entrada = hora_entrada;
    if (hora_salida) employeeData.hora_salida = hora_salida;
    if (horario) employeeData.horario = horario;
    if (horarios_por_dia) employeeData.horarios_por_dia = horarios_por_dia;
    if (fecha_fin_contrato) employeeData.fecha_fin_contrato = fecha_fin_contrato;

    const { data: empRecord, error: empError } = await supabaseAdmin
      .from('employees')
      .insert(employeeData)
      .select('id')
      .single();

    if (empError) {
      // Rollback: delete role and auth user
      await supabaseAdmin.from('user_roles').delete().eq('user_id', userId);
      try {
        await fetch(
          `${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users/${userId}`,
          {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
              'apikey': Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
            },
          }
        );
      } catch (e) {
        console.error('Failed to rollback auth user:', e);
      }
      throw empError;
    }

    // Step 4: Send welcome email in background (fire-and-forget)
    // Using EdgeRuntime.waitUntil so the response returns immediately
    // while the email is sent asynchronously in the background.
    const sendEmailTask = (async () => {
      try {
        const welcomeRes = await fetch(
          `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-welcome-email`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': authHeader,
            },
            body: JSON.stringify({ employeeId: empRecord.id, email, password }),
          }
        );
        if (!welcomeRes.ok) {
          console.error('Welcome email failed:', await welcomeRes.text());
        }
      } catch (emailErr) {
        console.error('Error sending welcome email:', emailErr);
      }
    })();

    // @ts-ignore - EdgeRuntime is provided by Supabase Edge Functions runtime
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
      // @ts-ignore
      EdgeRuntime.waitUntil(sendEmailTask);
    }

    return new Response(
      JSON.stringify({ success: true, userId, employeeId: empRecord.id }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error: any) {
    const weak = error?.code === 'weak_password' || /weak and easy to guess/i.test(error?.message || '');
    const msg = weak ? 'Esta contraseña aparece en filtraciones conocidas y es fácil de adivinar. Elige otra contraseña distinta.' : error?.message || error?.error_description || error?.hint || error?.details || (typeof error === 'string' ? error : JSON.stringify(error)) || 'Unknown error';
    console.error('Error in onboard-employee:', msg, JSON.stringify(error));
    return new Response(
      JSON.stringify({ error: msg }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: weak ? 200 : 400 }
    );
  }
});
