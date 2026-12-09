import { requireInternal } from '../_shared/internalAuth.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_BYTES = 14 * 1024 * 1024;

Deno.serve(async (req) => {
  const denied = await requireInternal(req,true);
  if (denied) return denied;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado" }, 401);
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    if (!lovableKey) return json({ error: "Lovable AI no está configurado" }, 500);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return json({ error: "Sesión inválida" }, 401);
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
    const list = (roles || []).map((r: { role: string }) => r.role);
    if (!list.includes("admin") && !list.includes("hr")) return json({ error: "Sin permiso" }, 403);

    const incoming = await req.formData();
    const file = incoming.get("file");
    if (!(file instanceof File) || !file.size) return json({ error: "No se recibió audio" }, 400);
    if (file.size > MAX_BYTES) return json({ error: "La grabación es demasiado larga" }, 400);

    const form = new FormData();
    form.append("model", "openai/gpt-transcribe");
    form.append("file", new File([file], "voz.webm", { type: file.type.startsWith("audio/") ? file.type : "audio/webm" }));
    form.append("response_format", "json");
    form.append("stream", "true");
    form.append("languages", "es");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${lovableKey}` },
      body: form,
    });
    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      console.error("transcribe error", res.status, detail);
      const msg = res.status === 402 ? "Se acabaron los créditos de IA del espacio de trabajo."
        : res.status === 429 ? "Demasiadas solicitudes, intenta en un momento."
        : "No se pudo transcribir el audio.";
      return json({ error: msg }, res.status === 402 || res.status === 429 || res.status === 403 ? res.status : 502);
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "", text = "", final: string | null = null;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";
      for (const p of parts) {
        const data = p.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data || data === "[DONE]") continue;
        try {
          const ev = JSON.parse(data);
          if (ev.type === "transcript.text.delta") text += ev.delta ?? "";
          else if (ev.type === "transcript.text.done") final = ev.text ?? text;
          else if (ev.type === "error") return json({ error: "No se pudo transcribir el audio." }, 502);
        } catch { /* ignora líneas parciales */ }
      }
    }
    return json({ text: (final ?? text).trim() });
  } catch (e) {
    console.error(e);
    return json({ error: "No se pudo transcribir el audio." }, 500);
  }
});
