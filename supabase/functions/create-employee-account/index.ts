import { requireInternal } from '../_shared/internalAuth.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Verify admin via JWT decode
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Unauthorized');
    const token = authHeader.replace('Bearer ', '');
    
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !user) throw new Error('Unauthorized');

    const { data: roleData } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (!roleData) throw new Error('Unauthorized: Admin access required');

    const { employeeId, email, password } = await req.json();

    if (!employeeId || !email || !password) {
      throw new Error('employeeId, email, and password are required');
    }

    if (password.length < 8) {
      throw new Error('La contraseña debe tener al menos 8 caracteres');
    }

    // Create auth user
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createError) throw createError;

    // Assign employee role
    const { error: roleError } = await supabaseAdmin
      .from('user_roles')
      .insert({ user_id: newUser.user.id, role: 'employee' });

    if (roleError) {
      // Cleanup: delete the created user
      await supabaseAdmin.auth.admin.deleteUser(newUser.user.id);
      throw roleError;
    }

    // Link employee record
    const { error: linkError } = await supabaseAdmin
      .from('employees')
      .update({ auth_user_id: newUser.user.id, email })
      .eq('id', employeeId);

    if (linkError) {
      await supabaseAdmin.from('user_roles').delete().eq('user_id', newUser.user.id);
      await supabaseAdmin.auth.admin.deleteUser(newUser.user.id);
      throw linkError;
    }

    // Send welcome email automatically
    try {
      const welcomeRes = await fetch(
        `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-welcome-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authHeader,
          },
          body: JSON.stringify({ employeeId, email, password }),
        }
      );
      if (!welcomeRes.ok) {
        console.error('Welcome email failed:', await welcomeRes.text());
      }
    } catch (emailErr) {
      console.error('Error sending welcome email:', emailErr);
      // Don't fail account creation if email fails
    }

    return new Response(
      JSON.stringify({ success: true, userId: newUser.user.id }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : 'Unknown error';
    const weak = /weak and easy to guess|weak_password|pwned/i.test(rawMsg + ' ' + ((error as any)?.code || ''));
    const msg = weak ? 'Esta contraseña aparece en filtraciones conocidas y es fácil de adivinar. Elige otra contraseña distinta.' : rawMsg;
    console.error('Error in create-employee-account:', msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: weak ? 200 : 400 }
    );
  }
});
