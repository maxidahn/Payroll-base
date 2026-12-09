import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('No authorization header');

    const token = authHeader.replace('Bearer ', '');
    const { data: { user: requestingUser }, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !requestingUser) throw new Error('Unauthorized');

    // Check admin or hr role
    const { data: roleData } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', requestingUser.id)
      .in('role', ['admin', 'hr']);

    if (!roleData || roleData.length === 0) {
      throw new Error('Unauthorized: Admin or HR access required');
    }

    const { employeeId, block } = await req.json();
    if (!employeeId || typeof block !== 'boolean') {
      throw new Error('employeeId and block (boolean) are required');
    }

    // Get employee's auth_user_id
    const { data: employee, error: empError } = await supabaseAdmin
      .from('employees')
      .select('auth_user_id, nombre, apellido')
      .eq('id', employeeId)
      .single();

    if (empError || !employee) throw new Error('Employee not found');
    if (!employee.auth_user_id) {
      throw new Error('Este empleado no tiene cuenta de acceso al portal');
    }

    // Prevent blocking yourself
    if (employee.auth_user_id === requestingUser.id) {
      throw new Error('No puedes bloquear tu propia cuenta');
    }

    // Use admin API to ban/unban the user
    if (block) {
      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(
        employee.auth_user_id,
        { ban_duration: '876600h' } // ~100 years = effectively permanent
      );
      if (banError) throw banError;
    } else {
      const { error: unbanError } = await supabaseAdmin.auth.admin.updateUserById(
        employee.auth_user_id,
        { ban_duration: 'none' }
      );
      if (unbanError) throw unbanError;
    }

    // Update portal_blocked field on employee
    await supabaseAdmin
      .from('employees')
      .update({ portal_blocked: block })
      .eq('id', employeeId);

    const nombre = `${employee.nombre} ${employee.apellido || ''}`.trim();
    const action = block ? 'bloqueado' : 'desbloqueado';

    return new Response(
      JSON.stringify({ success: true, message: `Acceso ${action} para ${nombre}` }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Toggle access error:', errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
