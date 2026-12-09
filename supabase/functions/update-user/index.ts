import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Verify the requesting user is an admin
    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      console.error('Auth error:', userError);
      throw new Error('Unauthorized');
    }

    // Check if user has admin role
    const { data: roleData, error: roleError } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleError || !roleData) {
      console.error('Role check error:', roleError);
      throw new Error('Unauthorized: Admin access required');
    }

    const { userId, email, password } = await req.json();

    if (!userId) {
      throw new Error('User ID is required');
    }

    const updateData: { email?: string; password?: string } = {};
    
    if (email) {
      updateData.email = email;
    }
    
    if (password) {
      if (password.length < 8) {
        throw new Error('La contraseña debe tener al menos 8 caracteres');
      }

      const hasUpperCase = /[A-Z]/.test(password);
      const hasLowerCase = /[a-z]/.test(password);
      const hasNumber = /[0-9]/.test(password);
      const hasSpecial = /[^A-Za-z0-9]/.test(password);

      if (!(hasUpperCase && hasLowerCase && (hasNumber || hasSpecial))) {
        throw new Error('La contraseña debe incluir mayúsculas, minúsculas, y un número o carácter especial');
      }

      updateData.password = password;
    }

    if (Object.keys(updateData).length === 0) {
      throw new Error('At least email or password must be provided');
    }

    console.log('Updating user:', userId, 'with data keys:', Object.keys(updateData));

    // Update the user
    const { data: updatedUser, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      userId,
      updateData
    );

    if (updateError) {
      console.error('Update error:', updateError);
      throw updateError;
    }

    console.log('User updated successfully:', updatedUser.user.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        user: updatedUser.user,
        message: 'User updated successfully'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : 'Unknown error occurred';
    const weak = /weak and easy to guess|weak_password|pwned/i.test(rawMsg + ' ' + ((error as any)?.code || ''));
    const errorMessage = weak ? 'Esta contraseña aparece en filtraciones conocidas y es fácil de adivinar. Elige otra contraseña distinta.' : rawMsg;
    console.error('Error in update-user:', errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: weak ? 200 : 400 
      }
    );
  }
});
