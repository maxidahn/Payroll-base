import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle, Landmark, MapPin, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa, useInvalidateEmpresa } from '@/lib/empresa';
import { toast } from 'sonner';

/**
 * Asistente de primeros pasos para una instalación nueva: empresa → sucursales → primer empleado.
 * Solo lo ve el admin mientras no lo dé por terminado.
 */
export default function PrimerosPasos() {
  const { isAdmin } = useAuth();
  const { empresa, loading } = useEmpresa();
  const invalidate = useInvalidateEmpresa();
  const visible = isAdmin && !loading && !empresa.primeros_pasos_completos;
  const { data } = useQuery({
    queryKey: ['primeros-pasos'],
    enabled: visible,
    queryFn: async () => {
      const [suc, emp] = await Promise.all([
        supabase.from('sucursales').select('id', { count: 'exact', head: true }),
        supabase.from('employees').select('id', { count: 'exact', head: true }),
      ]);
      return { sucursales: suc.count ?? 0, empleados: emp.count ?? 0 };
    },
  });
  if (!visible) return null;

  const pasos = [
    { hecho: !!empresa.nombre_comercial.trim(), titulo: 'Completa la ficha de la empresa', texto: 'Nombre, giro, RFC, logos y remitente de correos.', to: '/settings?seccion=ficha', accion: 'Abrir ficha', icon: Landmark },
    { hecho: (data?.sucursales ?? 0) > 0, titulo: 'Da de alta tus sucursales', texto: 'Cada sucursal con su dirección y ubicación para la asistencia.', to: '/settings?seccion=empresa', accion: 'Agregar sucursal', icon: MapPin },
    { hecho: (data?.empleados ?? 0) > 0, titulo: 'Registra tu primer empleado', texto: 'Con su sueldo, horario y datos de pago.', to: '/employees/new', accion: 'Nuevo empleado', icon: UserPlus },
  ];
  const listos = pasos.filter((p) => p.hecho).length;

  const terminar = async () => {
    const { error } = await supabase.from('empresa_config').update({ primeros_pasos_completos: true }).eq('id', 1);
    if (error) return toast.error('No se pudo guardar', { description: error.message });
    await invalidate();
  };

  return (
    <section aria-labelledby="primeros-pasos" className="rounded-xl border border-primary/30 bg-primary/5 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="primeros-pasos" className="text-lg font-semibold">Primeros pasos</h2>
          <p className="text-sm text-muted-foreground">{listos} de {pasos.length} listos. Con esto ya puedes generar tu primera nómina.</p>
        </div>
        {listos === pasos.length && <Button className="admin-touch rounded-lg" onClick={terminar}>Terminar</Button>}
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {pasos.map((p, i) => {
          const Icon = p.icon;
          return (
            <li key={p.titulo} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
              <div className="flex items-center gap-2">
                {p.hecho ? <CheckCircle2 className="h-5 w-5 text-primary" aria-label="Hecho" /> : <Circle className="h-5 w-5 text-muted-foreground" aria-label="Pendiente" />}
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Paso {i + 1}</span>
                <Icon className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="font-medium">{p.titulo}</p>
              <p className="text-sm text-muted-foreground">{p.texto}</p>
              {!p.hecho && <Button asChild variant="outline" className="admin-touch mt-auto rounded-lg"><Link to={p.to}>{p.accion}</Link></Button>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
