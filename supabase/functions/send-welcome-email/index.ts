import { leerEmpresa, escapeHtml } from '../_shared/empresa.ts';
import { requireInternal } from '../_shared/internalAuth.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};


interface FeatureBlock {
  icon: string;
  title: string;
  description: string;
}

interface WelcomeEmailConfig {
  headerSubtitle: string;
  greeting: string;
  welcomeMessage: string;
  introMessage: string;
  credentialsNote: string;
  ctaButtonText: string;
  featuresTitle: string;
  features: FeatureBlock[];
  reminderText: string;
  footerMessage: string;
  footerNote: string;
  subjectTemplate: string;
}

const DEFAULT_CONFIG: WelcomeEmailConfig = {
  headerSubtitle: 'PORTAL DEL EMPLEADO',
  greeting: '¡Hola, {{nombre}}! 👋',
  welcomeMessage: '¡Te damos la bienvenida al equipo de <strong>{{empresa}}</strong>! 🎉<br/>Estamos muy contentos de tenerte como parte de la familia. Tu puesto como <strong>{{puesto}}</strong> en <strong>{{sucursal}}</strong> ya está listo.',
  introMessage: 'Hemos preparado un portal especial para que puedas gestionar todo lo relacionado con tu trabajo de manera fácil y rápida. ¡Aquí te contamos cómo funciona!',
  credentialsNote: 'Te recomendamos cambiar tu contraseña al primer ingreso desde tu perfil.',
  ctaButtonText: 'Ingresar al Portal',
  featuresTitle: '📋 ¿Qué puedes hacer desde el portal?',
  features: [
    { icon: '⏰', title: 'Registrar tu asistencia', description: 'Al llegar a tu sucursal, abre el portal y escanea el código QR para registrar tu <strong>hora de entrada</strong>. Al terminar tu turno, haz lo mismo para marcar tu <strong>hora de salida</strong>. ¡Así de fácil!' },
    { icon: '📝', title: 'Solicitudes desde tu celular', description: '¿Necesitas un día libre? ¿Un cambio de horario? ¿Un adelanto de dinero? Todo lo puedes solicitar directamente desde el portal.' },
    { icon: '💰', title: 'Consulta tu nómina', description: 'Revisa tus recibos de nómina quincenales, bonos, descuentos y adelantos. Todo transparente y al alcance de tu mano.' },
    { icon: '📰', title: 'Entérate de las novedades', description: 'Mantente al día con las noticias y comunicados de {{empresa}} directamente desde tu portal. ¡No te pierdas nada!' },
  ],
  reminderText: '<strong>📄 ¡No olvides!</strong> Revisa el <strong>manual de normas y conductas</strong> en la sección <strong>Documentos</strong> del portal.',
  footerMessage: 'Con cariño, el equipo de <strong>{{empresa}}</strong>',
  footerNote: 'Este correo fue enviado automáticamente. Si tienes dudas, consulta con tu administrador.',
  subjectTemplate: '¡Bienvenid@ al equipo de {{empresa}}, {{nombre}}! 🎉',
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

    // Verify caller is admin/hr
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Unauthorized');
    const token = authHeader.replace('Bearer ', '');
    const {data:{user},error:authError}=await supabaseAdmin.auth.getUser(token);
    if(authError||!user)throw new Error('Unauthorized');
    
    const { data: roleData } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['admin', 'hr'])
      .maybeSingle();

    if (!roleData) throw new Error('Unauthorized: Admin/HR access required');

    const { employeeId, email, password } = await req.json();

    if (!employeeId || !email) {
      throw new Error('employeeId and email are required');
    }

    // Get employee data
    const { data: employee, error: empError } = await supabaseAdmin
      .from('employees')
      .select('nombre, apellido, puesto, sucursal')
      .eq('id', employeeId)
      .single();

    if (empError || !employee) throw new Error('Employee not found');

    // Marca de esta instalación (ficha «Empresa»)
    const empresa = await leerEmpresa(supabaseAdmin);
    if (!empresa.remitente) throw new Error('Configura el correo remitente en Configuración → Ficha de la empresa');
    if (!empresa.urlApp) throw new Error('Configura el dominio de la app en Configuración → Ficha de la empresa');
    const logoUrl = empresa.logoOscuroUrl;
    const nombre = employee.nombre;

    // Load custom email template config from configuraciones
    let emailConfig = DEFAULT_CONFIG;
    const { data: configRow } = await supabaseAdmin
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'welcome_email_template')
      .maybeSingle();

    if (configRow?.valor) {
      try {
        const parsed = JSON.parse(configRow.valor);
        emailConfig = { ...DEFAULT_CONFIG, ...parsed };
      } catch { /* use default */ }
    }

    // Build the HTML email
    const htmlContent = buildWelcomeEmail({
      nombre,
      email,
      password: password || null,
      portalUrl: `${empresa.urlApp}/auth`,
      logoUrl,
      empresa: empresa.nombre,
      color: empresa.color,
      puesto: employee.puesto,
      sucursal: employee.sucursal,
      config: emailConfig,
    });

    const subject = replaceVars(emailConfig.subjectTemplate, nombre, employee.puesto, employee.sucursal, empresa.nombre);

    // Send email using Resend
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) throw new Error('RESEND_API_KEY not configured');

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: empresa.remitente,
        to: [email],
        subject,
        html: htmlContent,
      }),
    });

    if (!emailResponse.ok) {
      const errText = await emailResponse.text();
      console.error('Email API error:', errText);
      throw new Error(`Failed to send email: ${errText}`);
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in send-welcome-email:', msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});

function replaceVars(text: string, nombre: string, puesto: string, sucursal: string, empresa = ''): string {
  return text
    .replace(/\{\{empresa\}\}/g, empresa)
    .replace(/\{\{nombre\}\}/g, nombre)
    .replace(/\{\{puesto\}\}/g, puesto)
    .replace(/\{\{sucursal\}\}/g, sucursal);
}

interface EmailData {
  nombre: string;
  email: string;
  password: string | null;
  portalUrl: string;
  logoUrl: string;
  puesto: string;
  sucursal: string;
  empresa: string;
  color: string;
  config: WelcomeEmailConfig;
}

function buildWelcomeEmail(data: EmailData): string {
  const { nombre, email, password, portalUrl, logoUrl, puesto, sucursal, empresa, color, config } = data;
  const rv = (t: string) => replaceVars(t, nombre, puesto, sucursal, escapeHtml(empresa));

  const credentialsSection = password ? `
    <div style="background-color: #f0faf5; border: 1px solid ${color}; border-radius: 12px; padding: 20px; margin: 24px 0;">
      <p style="margin: 0 0 8px; font-size: 14px; font-weight: 600; color: #1a1a2e;">🔐 Tus datos de acceso:</p>
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 6px 0; font-size: 14px; color: #666; width: 100px;">Usuario:</td>
          <td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #1a1a2e;">${email}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-size: 14px; color: #666;">Contraseña:</td>
          <td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #1a1a2e;">${password}</td>
        </tr>
      </table>
      <p style="margin: 12px 0 0; font-size: 12px; color: #888;">${rv(config.credentialsNote)}</p>
    </div>
  ` : `
    <div style="background-color: #f0faf5; border: 1px solid ${color}; border-radius: 12px; padding: 20px; margin: 24px 0;">
      <p style="margin: 0 0 8px; font-size: 14px; font-weight: 600; color: #1a1a2e;">🔐 Tu usuario de acceso:</p>
      <p style="margin: 0; font-size: 14px; color: #1a1a2e; font-weight: 600;">${email}</p>
      <p style="margin: 8px 0 0; font-size: 12px; color: #888;">Utiliza la contraseña que te proporcionó tu administrador.</p>
    </div>
  `;

  const featuresHtml = config.features.map(f => `
    <div style="background-color: #f8f9fa; border-radius: 12px; padding: 16px 20px; margin-bottom: 12px;">
      <p style="margin: 0 0 4px; font-size: 14px; font-weight: 600; color: #1a1a2e;">${f.icon} ${rv(f.title)}</p>
      <p style="margin: 0; font-size: 13px; color: #666; line-height: 1.5;">${rv(f.description)}</p>
    </div>
  `).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Bienvenida</title>
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff;">
    <div style="background-color: #1a1a2e; padding: 32px 40px; text-align: center; border-radius: 0 0 24px 24px;">
      ${logoUrl ? `<img src="${logoUrl}" alt="${escapeHtml(empresa)}" style="height: 60px; margin-bottom: 12px;" />` : `<p style="margin: 0 0 8px; color: #fff; font-size: 22px; font-weight: 700;">${escapeHtml(empresa)}</p>`}
      <p style="margin: 0; color: ${color}; font-size: 14px; letter-spacing: 2px;">${rv(config.headerSubtitle)}</p>
    </div>
    <div style="padding: 40px 40px 24px;">
      <h1 style="margin: 0 0 8px; font-size: 26px; color: #1a1a2e; font-weight: 700;">${rv(config.greeting)}</h1>
      <p style="margin: 0 0 24px; font-size: 16px; color: #555; line-height: 1.6;">${rv(config.welcomeMessage)}</p>
      <p style="margin: 0 0 16px; font-size: 15px; color: #555; line-height: 1.6;">${rv(config.introMessage)}</p>
      ${credentialsSection}
      <div style="text-align: center; margin: 28px 0;">
        <a href="${portalUrl}" style="display: inline-block; background-color: ${color}; color: #ffffff; text-decoration: none; padding: 14px 40px; border-radius: 12px; font-size: 16px; font-weight: 600; letter-spacing: 0.5px;">${rv(config.ctaButtonText)}</a>
      </div>
      <div style="margin: 32px 0 0;">
        <h2 style="margin: 0 0 16px; font-size: 18px; color: #1a1a2e;">${rv(config.featuresTitle)}</h2>
        ${featuresHtml}
      </div>
      <div style="background-color: #fff8e1; border: 1px solid #ffc107; border-radius: 12px; padding: 16px 20px; margin: 24px 0;">
        <p style="margin: 0; font-size: 14px; color: #1a1a2e; line-height: 1.6;">${rv(config.reminderText)}</p>
      </div>
    </div>
    <div style="background-color: #f8f9fa; padding: 24px 40px; text-align: center; border-radius: 24px 24px 0 0; margin-top: 16px;">
      <p style="margin: 0 0 8px; font-size: 13px; color: #888;">${rv(config.footerMessage)}</p>
      <p style="margin: 0; font-size: 11px; color: #aaa;">${rv(config.footerNote)}</p>
    </div>
  </div>
</body>
</html>`;
}
