import { nombreEmpresa, logoOscuroUrl, empresaActual } from '@/lib/empresa';
import { escapeHtml } from '@/lib/escapeHtml';
import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar } from '@/components/settings/SettingsForm';
import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Mail, Eye, Edit, Save, RotateCcw, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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
    {
      icon: '⏰',
      title: 'Registrar tu asistencia',
      description: 'Al llegar a tu sucursal, abre el portal y escanea el código QR para registrar tu <strong>hora de entrada</strong>. Al terminar tu turno, haz lo mismo para marcar tu <strong>hora de salida</strong>. ¡Así de fácil!',
    },
    {
      icon: '📝',
      title: 'Solicitudes desde tu celular',
      description: '¿Necesitas un día libre? ¿Un cambio de horario? ¿Un adelanto de dinero? Todo lo puedes solicitar directamente desde el portal. Tu solicitud llegará al equipo administrativo y recibirás respuesta rápidamente.',
    },
    {
      icon: '💰',
      title: 'Consulta tu nómina',
      description: 'Revisa tus recibos de nómina quincenales, bonos, descuentos y adelantos. Todo transparente y al alcance de tu mano.',
    },
    {
      icon: '📰',
      title: 'Entérate de las novedades',
      description: 'Mantente al día con las noticias y comunicados de {{empresa}} directamente desde tu portal. ¡No te pierdas nada!',
    },
  ],
  reminderText: '<strong>📄 ¡No olvides!</strong> Revisa el <strong>manual de normas y conductas</strong> en la sección <strong>Documentos</strong> del portal. Y aprovecha para subir tu foto de perfil desde <strong>Mi Cuenta</strong> 📸',
  footerMessage: 'Con cariño, el equipo de <strong>{{empresa}}</strong>',
  footerNote: 'Este correo fue enviado automáticamente. Si tienes dudas, consulta con tu administrador.',
  subjectTemplate: '¡Bienvenid@ al equipo de {{empresa}}, {{nombre}}! 🎉',
};

const CONFIG_KEY = 'welcome_email_template';

const WelcomeEmailEditor = () => {
  const [config, setConfig] = useState<WelcomeEmailConfig>(DEFAULT_CONFIG);
  const [logoUrl, setLogoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState('edit');

  useEffect(() => {
    setLogoUrl(logoOscuroUrl() || '');
  }, []);

  const reloadConfig = useCachedRead('welcome_email', async () => {
    const { data } = await supabase
      .from('configuraciones')
      .select('valor')
      .eq('clave', CONFIG_KEY)
      .maybeSingle();
    return data ?? null;
  }, (data) => {
    if (data?.valor) {
      try {
        const parsed = JSON.parse(data.valor);
        setConfig({ ...DEFAULT_CONFIG, ...parsed });
      } catch { /* use default */ }
    }
    setLoaded(true);
  }, () => setLoaded(true));

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: existing } = await supabase
        .from('configuraciones')
        .select('id')
        .eq('clave', CONFIG_KEY)
        .maybeSingle();

      const valor = JSON.stringify(config);
      if (existing) {
        await supabase.from('configuraciones').update({ valor }).eq('clave', CONFIG_KEY);
      } else {
        await supabase.from('configuraciones').insert({ clave: CONFIG_KEY, valor, descripcion: 'Plantilla del correo de bienvenida' });
      }
      void reloadConfig().catch(() => {});
      toast.success('Plantilla guardada correctamente');
    } catch {
      toast.error('Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setConfig(DEFAULT_CONFIG);
    toast.info('Plantilla restaurada a valores predeterminados (guarda para aplicar)');
  };

  const updateFeature = (index: number, field: keyof FeatureBlock, value: string) => {
    setConfig(prev => ({
      ...prev,
      features: prev.features.map((f, i) => i === index ? { ...f, [field]: value } : f),
    }));
  };

  const addFeature = () => {
    setConfig(prev => ({
      ...prev,
      features: [...prev.features, { icon: '✨', title: 'Nueva sección', description: 'Descripción de la sección' }],
    }));
  };

  const removeFeature = (index: number) => {
    setConfig(prev => ({
      ...prev,
      features: prev.features.filter((_, i) => i !== index),
    }));
  };

  const previewHtml = buildPreviewHtml(config, logoUrl);

  // Replace placeholders for preview display
  const previewSubject = config.subjectTemplate.replace('{{nombre}}', 'Juan');

  if (!loaded) return null;

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Correo de Bienvenida</CardTitle>
              <CardDescription>Personaliza el correo que reciben los empleados al crear su cuenta</CardDescription>
            </div>
          </div>
          <div className="flex gap-2">
            <Button className="admin-touch rounded-lg" variant="outline" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />Restaurar
            </Button>
            <Button className="admin-touch hidden rounded-lg lg:inline-flex" size="sm" onClick={handleSave} disabled={saving}>
              <Save className="h-3.5 w-3.5 mr-1.5" />{saving ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2 mb-4">
            <TabsTrigger value="edit" className="gap-2 admin-touch">
              <Edit className="h-4 w-4" />Editar
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-2 admin-touch">
              <Eye className="h-4 w-4" />Vista previa
            </TabsTrigger>
          </TabsList>

          <TabsContent value="edit" className="space-y-6">
            {/* Subject */}
            <div className="space-y-2">
              <Label className="font-semibold">Asunto del correo</Label>
              <Input className="admin-field rounded-lg"
                value={config.subjectTemplate}
                onChange={e => setConfig(prev => ({ ...prev, subjectTemplate: e.target.value }))}
                placeholder="Asunto del correo"
              />
              <p className="text-[11px] text-muted-foreground">Variables: {'{{empresa}}'}, {'{{nombre}}'}, {'{{puesto}}'}, {'{{sucursal}}'}</p>
            </div>

            {/* Header */}
            <div className="space-y-2">
              <Label className="font-semibold">Subtítulo del encabezado</Label>
              <Input className="admin-field rounded-lg"
                value={config.headerSubtitle}
                onChange={e => setConfig(prev => ({ ...prev, headerSubtitle: e.target.value }))}
              />
            </div>

            {/* Greeting & Welcome */}
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <Label className="font-semibold">Saludo</Label>
                <Input className="admin-field rounded-lg"
                  value={config.greeting}
                  onChange={e => setConfig(prev => ({ ...prev, greeting: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label className="font-semibold">Mensaje de bienvenida</Label>
                <Textarea
                  value={config.welcomeMessage}
                  onChange={e => setConfig(prev => ({ ...prev, welcomeMessage: e.target.value }))}
                  className="min-h-[80px] admin-field"
                />
                <p className="text-[11px] text-muted-foreground">Soporta HTML: &lt;strong&gt;, &lt;br/&gt;. Variables: {'{{empresa}}'}, {'{{nombre}}'}, {'{{puesto}}'}, {'{{sucursal}}'}</p>
              </div>
              <div className="space-y-2">
                <Label className="font-semibold">Mensaje introductorio</Label>
                <Textarea
                  value={config.introMessage}
                  onChange={e => setConfig(prev => ({ ...prev, introMessage: e.target.value }))}
                  className="min-h-[60px] admin-field"
                />
              </div>
            </div>

            {/* Credentials note */}
            <div className="space-y-2">
              <Label className="font-semibold">Nota de credenciales</Label>
              <Input className="admin-field rounded-lg"
                value={config.credentialsNote}
                onChange={e => setConfig(prev => ({ ...prev, credentialsNote: e.target.value }))}
              />
            </div>

            {/* CTA */}
            <div className="space-y-2">
              <Label className="font-semibold">Texto del botón</Label>
              <Input className="admin-field rounded-lg"
                value={config.ctaButtonText}
                onChange={e => setConfig(prev => ({ ...prev, ctaButtonText: e.target.value }))}
              />
            </div>

            {/* Features */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label className="font-semibold">{config.featuresTitle}</Label>
                <div className="flex w-full gap-2 lg:w-auto">
                  <Input
                    value={config.featuresTitle}
                    onChange={e => setConfig(prev => ({ ...prev, featuresTitle: e.target.value }))}
                    className="h-11 min-w-0 flex-1 text-base lg:h-8 lg:w-60 lg:flex-none lg:text-xs"
                  />
                  <Button className="admin-touch rounded-lg" variant="outline" size="sm" onClick={addFeature}>
                    <Plus className="h-3.5 w-3.5 mr-1" />Agregar
                  </Button>
                </div>
              </div>
              {config.features.map((feature, idx) => (
                <div key={idx} className="border border-border rounded-lg p-3 space-y-2 bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Input
                      value={feature.icon}
                      onChange={e => updateFeature(idx, 'icon', e.target.value)}
                      className="w-14 h-8 text-center text-sm"
                      placeholder="🔹"
                    />
                    <Input
                      value={feature.title}
                      onChange={e => updateFeature(idx, 'title', e.target.value)}
                      className="flex-1 h-8 text-sm"
                      placeholder="Título de la sección"
                    />
                    {config.features.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={() => removeFeature(idx)} className="h-8 w-8 p-0 text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <Textarea
                    value={feature.description}
                    onChange={e => updateFeature(idx, 'description', e.target.value)}
                    className="min-h-[50px] text-sm admin-field"
                    placeholder="Descripción..."
                  />
                </div>
              ))}
            </div>

            {/* Reminder */}
            <div className="space-y-2">
              <Label className="font-semibold">Recordatorio (caja amarilla)</Label>
              <Textarea
                value={config.reminderText}
                onChange={e => setConfig(prev => ({ ...prev, reminderText: e.target.value }))}
                className="min-h-[60px] admin-field"
              />
            </div>

            {/* Footer */}
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <Label className="font-semibold">Mensaje del pie</Label>
                <Input className="admin-field rounded-lg"
                  value={config.footerMessage}
                  onChange={e => setConfig(prev => ({ ...prev, footerMessage: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label className="font-semibold">Nota del pie</Label>
                <Input className="admin-field rounded-lg"
                  value={config.footerNote}
                  onChange={e => setConfig(prev => ({ ...prev, footerNote: e.target.value }))}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="preview">
            <div className="border rounded-xl overflow-hidden bg-white">
              <div className="bg-muted/60 border-b px-4 py-3 flex items-center gap-3">
                <div className="flex gap-1.5">
                  <div className="h-3 w-3 rounded-full bg-destructive/40" />
                  <div className="h-3 w-3 rounded-full bg-warm/10" />
                  <div className="h-3 w-3 rounded-full bg-primary/40" />
                </div>
                <div className="flex-1 text-center">
                  <p className="text-xs text-muted-foreground font-medium">{previewSubject}</p>
                </div>
              </div>
              <iframe
                srcDoc={previewHtml}
                className="w-full border-0"
                style={{ height: '720px', minHeight: '720px' }}
                title="Vista previa del correo de bienvenida"
                sandbox="allow-same-origin"
              />
            </div>
          </TabsContent>
        </Tabs>
        <MobileSaveBar className="mt-4 lg:hidden">
          <Button className="admin-touch w-full rounded-lg" size="sm" onClick={handleSave} disabled={saving}>
            <Save className="h-3.5 w-3.5 mr-1.5" />{saving ? 'Guardando...' : 'Guardar'}
          </Button>
        </MobileSaveBar>

        <p className="text-xs text-muted-foreground mt-3">
          Este correo se envía automáticamente al crear una cuenta de portal. También puede reenviarse desde la ficha del empleado.
        </p>
      </CardContent>
    </Card>
  );
};

function replaceVars(text: string): string {
  return text
    .replace(/\{\{empresa\}\}/g, escapeHtml(nombreEmpresa()))
    .replace(/\{\{nombre\}\}/g, 'Juan')
    .replace(/\{\{puesto\}\}/g, 'Auxiliar')
    .replace(/\{\{sucursal\}\}/g, 'Sucursal Centro');
}

function buildPreviewHtml(config: WelcomeEmailConfig, logoUrl: string): string {
  const color = empresaActual().color_principal || '#1f6f5c';
  const featuresHtml = config.features.map(f => `
    <div style="background-color: #f8f9fa; border-radius: 12px; padding: 16px 20px; margin-bottom: 12px;">
      <p style="margin: 0 0 4px; font-size: 14px; font-weight: 600; color: #1a1a2e;">${f.icon} ${replaceVars(f.title)}</p>
      <p style="margin: 0; font-size: 13px; color: #666; line-height: 1.5;">${replaceVars(f.description)}</p>
    </div>
  `).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff;">
    <div style="background-color: #1a1a2e; padding: 32px 40px; text-align: center; border-radius: 0 0 24px 24px;">
      ${logoUrl ? `<img src="${logoUrl}" alt="Logo" style="height: 60px; margin-bottom: 12px;" crossorigin="anonymous" />` : `<p style="margin: 0; color: #fff; font-size: 22px; font-weight: 700;">${escapeHtml(nombreEmpresa())}</p>`}
      <p style="margin: 0; color: ${color}; font-size: 14px; letter-spacing: 2px;">${config.headerSubtitle}</p>
    </div>
    <div style="padding: 40px 40px 24px;">
      <h1 style="margin: 0 0 8px; font-size: 26px; color: #1a1a2e; font-weight: 700;">${replaceVars(config.greeting)}</h1>
      <p style="margin: 0 0 24px; font-size: 16px; color: #555; line-height: 1.6;">${replaceVars(config.welcomeMessage)}</p>
      <p style="margin: 0 0 16px; font-size: 15px; color: #555; line-height: 1.6;">${replaceVars(config.introMessage)}</p>
      <div style="background-color: #f0faf5; border: 1px solid ${color}; border-radius: 12px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0 0 8px; font-size: 14px; font-weight: 600; color: #1a1a2e;">🔐 Tus datos de acceso:</p>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td style="padding: 6px 0; font-size: 14px; color: #666; width: 100px;">Usuario:</td><td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #1a1a2e;">juan.perez@correo.com</td></tr>
          <tr><td style="padding: 6px 0; font-size: 14px; color: #666;">Contraseña:</td><td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #1a1a2e;">••••••••</td></tr>
        </table>
        <p style="margin: 12px 0 0; font-size: 12px; color: #888;">${config.credentialsNote}</p>
      </div>
      <div style="text-align: center; margin: 28px 0;">
        <a href="#" style="display: inline-block; background-color: ${color}; color: #ffffff; text-decoration: none; padding: 14px 40px; border-radius: 12px; font-size: 16px; font-weight: 600; letter-spacing: 0.5px;">${config.ctaButtonText}</a>
      </div>
      <div style="margin: 32px 0 0;">
        <h2 style="margin: 0 0 16px; font-size: 18px; color: #1a1a2e;">${replaceVars(config.featuresTitle)}</h2>
        ${featuresHtml}
      </div>
      <div style="background-color: #fff8e1; border: 1px solid #ffc107; border-radius: 12px; padding: 16px 20px; margin: 24px 0;">
        <p style="margin: 0; font-size: 14px; color: #1a1a2e; line-height: 1.6;">${replaceVars(config.reminderText)}</p>
      </div>
    </div>
    <div style="background-color: #f8f9fa; padding: 24px 40px; text-align: center; border-radius: 24px 24px 0 0; margin-top: 16px;">
      <p style="margin: 0 0 8px; font-size: 13px; color: #888;">${replaceVars(config.footerMessage)}</p>
      <p style="margin: 0; font-size: 11px; color: #aaa;">${config.footerNote}</p>
    </div>
  </div>
</body>
</html>`;
}

export default WelcomeEmailEditor;
