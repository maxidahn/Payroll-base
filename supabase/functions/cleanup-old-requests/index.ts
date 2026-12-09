import { requireInternal } from '../_shared/internalAuth.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const cutoff = sixMonthsAgo.toISOString();

    // Get old requests with files to clean up storage
    const { data: oldRequests, error: fetchError } = await supabase
      .from("employee_requests")
      .select("id, file_url")
      .lt("created_at", cutoff);

    if (fetchError) throw fetchError;

    // Delete files from storage if they exist
    const filePaths: string[] = [];
    for (const req of oldRequests || []) {
      if (req.file_url) {
        // Extract path from public URL
        const match = req.file_url.match(/absence_documents\/(.+)$/);
        if (match) filePaths.push(decodeURIComponent(match[1].split('?')[0]));
        else if (!req.file_url.includes('://') && !req.file_url.includes('..')) filePaths.push(req.file_url);
      }
    }

    if (filePaths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from("absence_documents")
        .remove(filePaths);
      if (storageError) {
        console.error("Error deleting files:", storageError);
      }
    }

    // Delete old requests
    const { error: deleteError, count } = await supabase
      .from("employee_requests")
      .delete()
      .lt("created_at", cutoff);

    if (deleteError) throw deleteError;

    console.log(`Cleaned up ${oldRequests?.length || 0} old requests and ${filePaths.length} files`);

    return new Response(
      JSON.stringify({
        success: true,
        deleted_requests: oldRequests?.length || 0,
        deleted_files: filePaths.length,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Cleanup error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Error inesperado' }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
