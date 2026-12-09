import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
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

    // Get the authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    // Verify the user making the request
    const token = authHeader.replace('Bearer ', '');
    const { data: { user: requestingUser }, error: userError } = await supabaseAdmin.auth.getUser(token);

    if (userError || !requestingUser) {
      console.error('Auth error:', userError);
      throw new Error('Unauthorized');
    }


    // Check if requesting user is admin
    const { data: roleData, error: roleError } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', requestingUser.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleError) {
      console.error('Role check error:', roleError);
      throw new Error('Error checking admin role');
    }

    if (!roleData) {
      throw new Error('Unauthorized: Admin access required');
    }

    // Get userId to delete from request body
    const { userId } = await req.json();

    if (!userId) {
      throw new Error('userId is required');
    }

    // Prevent self-deletion
    if (userId === requestingUser.id) {
      throw new Error('No puedes eliminarte a ti mismo');
    }

    console.log('Deleting user:', userId);

    // 0. Unlink employee profile(s) from this auth user (keeps payroll/history intact)
    const { error: unlinkEmployeeError } = await supabaseAdmin
      .from('employees')
      .update({ auth_user_id: null })
      .eq('auth_user_id', userId);

    if (unlinkEmployeeError) {
      console.error('Error unlinking employee auth_user_id:', unlinkEmployeeError);
      throw new Error('Error desvinculando el usuario del empleado');
    }

    // 1. Delete user roles first (if any exist)
    const { error: deleteRolesError } = await supabaseAdmin
      .from('user_roles')
      .delete()
      .eq('user_id', userId);

    if (deleteRolesError) {
      console.error('Error deleting user roles:', deleteRolesError);
      // Continue anyway - user might not have roles
    }

    // 2. Delete user from auth.users
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (deleteError) {
      console.error('Error deleting user:', deleteError);

      // If the auth user is already gone, consider operation successful
      const err = deleteError as { message?: string; code?: string; status?: number };
      const isAlreadyDeleted =
        err.status === 404 ||
        err.code === 'user_not_found' ||
        (err.message ?? '').toLowerCase().includes('user not found');

      if (!isAlreadyDeleted) {
        throw deleteError;
      }
    }

    console.log('User deleted successfully:', userId);

    return new Response(
      JSON.stringify({ success: true, message: 'Usuario eliminado exitosamente' }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, 
        status: 200 
      }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Delete user error:', errorMessage);
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, 
        status: 400 
      }
    );
  }
});
