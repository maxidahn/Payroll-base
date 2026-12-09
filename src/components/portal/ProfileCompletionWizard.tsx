import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, ChevronLeft, ChevronRight, Upload, FileCheck, User, CreditCard, Phone, FileText, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { invalidateMiEmpleado } from '@/lib/appCache';

interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'date' | 'email' | 'tel';
  placeholder?: string;
}

interface StepDef {
  id: string;
  title: string;
  description: string;
  icon: typeof User;
  fields?: FieldDef[];
  documents?: { key: string; label: string; folder: string }[];
}

const STEPS: StepDef[] = [
  {
    id: 'personal',
    title: 'Datos personales',
    description: 'Información básica de contacto e identificación',
    icon: User,
    fields: [
      { key: 'telefono', label: 'Teléfono', type: 'tel', placeholder: '55 1234 5678' },
      { key: 'direccion', label: 'Dirección', type: 'text', placeholder: 'Calle, número, colonia, CP' },
      { key: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date' },
      { key: 'curp', label: 'CURP', type: 'text', placeholder: '18 caracteres' },
      { key: 'rfc', label: 'RFC', type: 'text', placeholder: '13 caracteres' },
      { key: 'nss', label: 'NSS (Seguro Social)', type: 'text', placeholder: '11 dígitos' },
    ],
  },
  {
    id: 'bancario',
    title: 'Datos bancarios',
    description: 'Para recibir tu nómina',
    icon: CreditCard,
    fields: [
      { key: 'banco', label: 'Banco', type: 'text', placeholder: 'Ej: BBVA, Banorte, Santander' },
      { key: 'cuenta_bancaria', label: 'Número de cuenta o CLABE', type: 'text', placeholder: '18 dígitos CLABE' },
    ],
  },
  {
    id: 'emergencia',
    title: 'Contacto de emergencia',
    description: 'Persona a contactar en caso necesario',
    icon: Phone,
    fields: [
      { key: 'contacto_emergencia_1_nombre', label: 'Nombre completo', type: 'text' },
      { key: 'contacto_emergencia_1_telefono', label: 'Teléfono', type: 'tel' },
    ],
  },
  {
    id: 'documentos',
    title: 'Documentos',
    description: 'Sube tu identificación oficial y comprobante de domicilio',
    icon: FileText,
    documents: [
      { key: 'archivo_identificacion_url', label: 'INE / Identificación oficial', folder: 'ine' },
      { key: 'comprobante_domicilio_url', label: 'Comprobante de domicilio', folder: 'comprobante' },
    ],
  },
];

const isFieldMissing = (val: any) => !val || (typeof val === 'string' && val.trim() === '');

const getMissingFromStep = (step: StepDef, employee: any): string[] => {
  const missing: string[] = [];
  step.fields?.forEach(f => {
    if (isFieldMissing(employee?.[f.key])) missing.push(f.key);
  });
  step.documents?.forEach(d => {
    if (isFieldMissing(employee?.[d.key])) missing.push(d.key);
  });
  return missing;
};

export const isProfileIncomplete = (employee: any): boolean => {
  if (!employee) return false;
  return STEPS.some(s => getMissingFromStep(s, employee).length > 0);
};

// Campos obligatorios para desbloquear el portal (todo lo demás se pide pero queda opcional)
export const REQUIRED_ONBOARDING_FIELDS: { key: string; label: string }[] = [
  { key: 'telefono', label: 'Teléfono' },
  { key: 'direccion', label: 'Dirección' },
  { key: 'fecha_nacimiento', label: 'Fecha de nacimiento' },
  { key: 'curp', label: 'CURP' },
  { key: 'rfc', label: 'RFC' },
  { key: 'nss', label: 'NSS' },
  { key: 'banco', label: 'Banco' },
  { key: 'cuenta_bancaria', label: 'Cuenta / CLABE' },
  { key: 'contacto_emergencia_1_nombre', label: 'Contacto de emergencia (nombre)' },
  { key: 'contacto_emergencia_1_telefono', label: 'Contacto de emergencia (teléfono)' },
  { key: 'archivo_identificacion_url', label: 'INE / Identificación' },
  { key: 'comprobante_domicilio_url', label: 'Comprobante de domicilio' },
];

export const getMissingRequiredOnboardingFields = (employee: any): string[] => {
  if (!employee) return [];
  return REQUIRED_ONBOARDING_FIELDS
    .filter(f => isFieldMissing(employee[f.key]))
    .map(f => f.label);
};

export const isOnboardingBlocked = (employee: any): boolean => {
  if (!employee) return false;
  return getMissingRequiredOnboardingFields(employee).length > 0;
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: any;
  employeeId: string;
  onUpdated: () => void;
  forceMode?: boolean;
  onOnboardingComplete?: () => void;
}

const ProfileCompletionWizard = ({ open, onOpenChange, employee, employeeId, onUpdated, forceMode = false, onOnboardingComplete }: Props) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Find first step that has missing items
  useEffect(() => {
    if (!open || !employee) return;
    const firstIncomplete = STEPS.findIndex(s => getMissingFromStep(s, employee).length > 0);
    setStepIndex(firstIncomplete >= 0 ? firstIncomplete : 0);
    const initial: Record<string, string> = {};
    STEPS.forEach(s => s.fields?.forEach(f => {
      initial[f.key] = employee[f.key] || '';
    }));
    setFormData(initial);
  }, [open, employee]);

  if (!employee) return null;

  const totalSteps = STEPS.length;
  const completedFields = STEPS.reduce((acc, s) => {
    const all = (s.fields?.length || 0) + (s.documents?.length || 0);
    const missing = getMissingFromStep(s, employee).length;
    return acc + (all - missing);
  }, 0);
  const totalFields = STEPS.reduce((acc, s) => acc + (s.fields?.length || 0) + (s.documents?.length || 0), 0);
  const overallPct = Math.round((completedFields / totalFields) * 100);

  const currentStep = STEPS[stepIndex];
  const Icon = currentStep.icon;

  const handleSaveStep = async (): Promise<boolean> => {
    if (!currentStep.fields?.length) return true;
    const updates: Record<string, string> = {};
    currentStep.fields.forEach(f => {
      const v = (formData[f.key] || '').trim();
      if (v) updates[f.key] = v;
    });
    if (Object.keys(updates).length === 0) return true;
    setSaving(true);
    const { error } = await supabase
      .from('employees')
      .update(updates as never)
      .eq('id', employeeId);
    setSaving(false);
    if (error) {
      toast.error('Error al guardar: ' + error.message);
      return false;
    }
    invalidateMiEmpleado(employeeId);
    onUpdated();
    return true;
  };

  const handleUploadDoc = async (file: File, dbField: string, folder: string) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('El archivo no puede superar 10MB');
      return;
    }
    const name = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
    const isImg = file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(name);
    if (!isPdf && !isImg) {
      toast.error('Sube un PDF o una imagen (JPG, PNG, HEIC)');
      return;
    }
    setUploadingKey(dbField);
    try {
      const ext = (name.split('.').pop() || 'bin').replace(/[^a-z0-9]/g, '');
      const path = `${employeeId}/${folder}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('identificaciones')
        .upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase
        .from('employees')
        .update({ [dbField]: path } as any)
        .eq('id', employeeId);
      if (dbErr) throw dbErr;
      toast.success('Documento cargado correctamente');
      invalidateMiEmpleado(employeeId);
      onUpdated();
      const updatedEmp = { ...employee, [dbField]: path };
      const wasBlocked = isOnboardingBlocked(employee);
      const nowUnblocked = !isOnboardingBlocked(updatedEmp);
      if (forceMode && wasBlocked && nowUnblocked) {
        toast.success('🎉 ¡Listo! Ya puedes registrar tu asistencia y usar todo el portal.');
        onOnboardingComplete?.();
      }
    } catch (err: any) {
      const msg = err?.message || err?.error?.message || err?.statusText || (typeof err === 'string' ? err : 'Error al subir documento');
      toast.error(msg);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleNext = async () => {
    const ok = await handleSaveStep();
    if (!ok) return;
    if (stepIndex < totalSteps - 1) {
      setStepIndex(stepIndex + 1);
    } else {
      // Check if everything is complete
      const stillIncomplete = STEPS.some(s => getMissingFromStep(s, employee).length > 0);
      if (!stillIncomplete) {
        toast.success('¡Tu perfil está completo! 🎉');
      }
      onOpenChange(false);
    }
  };

  const handleSkipForNow = () => {
    onOpenChange(false);
  };

  const stepMissing = getMissingFromStep(currentStep, employee);
  const stepIsComplete = stepMissing.length === 0;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (forceMode && !o) return; onOpenChange(o); }}>
      <DialogContent
        className={`max-w-lg max-h-[90vh] overflow-y-auto ${forceMode ? '[&>button.absolute]:hidden' : ''}`}
        onInteractOutside={(e) => { if (forceMode) e.preventDefault(); }}
        onEscapeKeyDown={(e) => { if (forceMode) e.preventDefault(); }}
      >


        <DialogHeader>
          <div className="flex items-center gap-2 text-primary mb-1">
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Completa tu perfil</span>
          </div>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="h-5 w-5 text-primary" />
            {currentStep.title}
          </DialogTitle>
          <DialogDescription>{currentStep.description}</DialogDescription>
        </DialogHeader>

        {/* Overall progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Paso {stepIndex + 1} de {totalSteps}</span>
            <span className="font-semibold text-foreground">{overallPct}% completado</span>
          </div>
          <Progress value={overallPct} className="h-2" />
          {/* Step indicators */}
          <div className="flex gap-1.5 pt-1">
            {STEPS.map((s, i) => {
              const done = getMissingFromStep(s, employee).length === 0;
              const active = i === stepIndex;
              return (
                <button
                  key={s.id}
                  onClick={() => setStepIndex(i)}
                  className={`flex-1 h-1.5 rounded-full transition-colors ${
                    active ? 'bg-primary' : done ? 'bg-green-500' : 'bg-muted'
                  }`}
                  aria-label={`Ir a ${s.title}`}
                />
              );
            })}
          </div>
        </div>

        {/* Step content */}
        <div className="space-y-4 py-2">
          {currentStep.fields?.map(f => {
            const isMissing = isFieldMissing(employee[f.key]);
            return (
              <div key={f.key} className="space-y-1.5">
                <Label className="flex items-center gap-2">
                  {f.label}
                  {!isMissing && <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />}
                </Label>
                <Input
                  type={f.type}
                  value={formData[f.key] || ''}
                  onChange={e => setFormData(d => ({ ...d, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              </div>
            );
          })}

          {currentStep.documents && currentStep.documents.length > 0 && (
            <div className="flex items-start gap-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-lg p-3">
              <span className="text-base leading-none">⚠️</span>
              <span>
                Necesitas subir tu <strong>INE</strong> y <strong>comprobante de domicilio</strong> para
                poder registrar asistencia y acceder al resto del portal.
              </span>
            </div>
          )}

          {currentStep.documents?.map(d => {
            const uploaded = !isFieldMissing(employee[d.key]);
            const uploading = uploadingKey === d.key;
            return (
              <div key={d.key} className="rounded-xl border p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {uploaded ? (
                      <FileCheck className="h-5 w-5 text-green-600" />
                    ) : (
                      <FileText className="h-5 w-5 text-muted-foreground" />
                    )}
                    <div>
                      <p className="font-medium text-sm">{d.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {uploaded ? 'Subido ✓' : 'PDF o imagen, máx 10MB'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant={uploaded ? 'outline' : 'default'}
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileRefs.current[d.key]?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                    {uploading ? 'Subiendo...' : uploaded ? 'Reemplazar' : 'Subir'}
                  </Button>
                  <input
                    ref={el => (fileRefs.current[d.key] = el)}
                    type="file"
                    accept="image/*,application/pdf,.heic,.heif"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadDoc(file, d.key, d.folder);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>
            );
          })}

          {stepIsComplete && (
            <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 dark:bg-green-950/30 rounded-lg p-3">
              <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
              <span>Esta sección ya está completa.</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStepIndex(Math.max(0, stepIndex - 1))}
            disabled={stepIndex === 0}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Atrás
          </Button>
          <div className="flex items-center gap-2">
            {!forceMode && (
              <Button variant="ghost" size="sm" onClick={handleSkipForNow}>
                Más tarde
              </Button>
            )}
            <Button size="sm" onClick={handleNext} disabled={saving}>
              {saving ? 'Guardando...' : stepIndex === totalSteps - 1 ? 'Finalizar' : 'Siguiente'}
              {stepIndex < totalSteps - 1 && <ChevronRight className="h-4 w-4 ml-1" />}
            </Button>
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProfileCompletionWizard;
