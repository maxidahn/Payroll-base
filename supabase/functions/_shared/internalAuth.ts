import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Content-Type':'application/json'};
export async function requireInternal(req:Request,allowEmployee=false,allowCompras=false){
 if(req.method==='OPTIONS')return null;
 const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')||'';const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
 // Existing scheduled jobs authenticate with this server-only credential.
 if(key&&token===key)return null;
 const client=createClient(Deno.env.get('SUPABASE_URL')||'',key);const {data:{user},error}=await client.auth.getUser(token);
 if(error||!user)return new Response(JSON.stringify({error:'No autorizado'}),{status:401,headers});
 const {data:roles}=await client.from('user_roles').select('role').eq('user_id',user.id);
 if(roles?.some((r:any)=>r.role==='admin'||r.role==='hr'))return null;
 if(allowCompras&&roles?.some((r:any)=>r.role==='compras'))return null;
 if(allowEmployee&&roles?.some((r:any)=>r.role==='employee')){const {data:e}=await client.from('employees').select('id').eq('auth_user_id',user.id).eq('activo',true).eq('portal_blocked',false).maybeSingle();if(e)return null;}
 return new Response(JSON.stringify({error:'Acceso interno requerido'}),{status:403,headers});
}
