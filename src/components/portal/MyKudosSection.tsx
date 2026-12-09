import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useKudoCategories, getCategoryMeta } from '@/hooks/useKudos';
import { format } from 'date-fns';

interface Row {
  id: string;
  category: string;
  message: string;
  created_at: string;
  from_employee_id: string;
  to_employee_id: string;
  other?: { nombre: string; apellido: string } | null;
}

const MyKudosSection = () => {
  const { employeeId } = useAuth();
  const categories = useKudoCategories();
  const [received, setReceived] = useState<Row[]>([]);
  const [sent, setSent] = useState<Row[]>([]);

  useEffect(() => {
    if (!employeeId) return;
    const load = async () => {
      const [r, s] = await Promise.all([
        supabase.from('kudos').select('id, category, message, created_at, from_employee_id, to_employee_id, other:employees!kudos_from_employee_id_fkey (nombre, apellido)').eq('to_employee_id', employeeId).eq('hidden', false).order('created_at', { ascending: false }),
        supabase.from('kudos').select('id, category, message, created_at, from_employee_id, to_employee_id, other:employees!kudos_to_employee_id_fkey (nombre, apellido)').eq('from_employee_id', employeeId).eq('hidden', false).order('created_at', { ascending: false }),
      ]);
      setReceived((r.data as any) || []);
      setSent((s.data as any) || []);
    };
    load();
  }, [employeeId]);

  const counts = categories.map((c) => ({ ...c, n: received.filter((r) => r.category === c.key).length }));
  const totalReceived = received.length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">👏 Mis reconocimientos</CardTitle>
            <CardDescription>Lo que has recibido y dado a tus compañeros</CardDescription>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold text-primary leading-none">{totalReceived}</p>
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">recibidos</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {totalReceived > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {counts.filter((c) => c.n > 0).map((c) => (
              <span key={c.key} className="text-xs px-2 py-1 rounded-full bg-accent border border-border/60">
                {c.emoji} {c.label} <span className="font-semibold ml-0.5">×{c.n}</span>
              </span>
            ))}
          </div>
        )}

        <Tabs defaultValue="received">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="received">Recibidos ({received.length})</TabsTrigger>
            <TabsTrigger value="sent">Enviados ({sent.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="received" className="mt-3">
            <List rows={received} categories={categories} direction="from" />
          </TabsContent>
          <TabsContent value="sent" className="mt-3">
            <List rows={sent} categories={categories} direction="to" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
};

const List = ({ rows, categories, direction }: { rows: Row[]; categories: any[]; direction: 'from' | 'to' }) => {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-6">Aún no hay nada por aquí.</p>;
  }
  return (
    <ul className="space-y-2 max-h-64 overflow-y-auto">
      {rows.map((r) => {
        const meta = getCategoryMeta(r.category, categories);
        const otherName = r.other ? `${r.other.nombre} ${r.other.apellido}` : '—';
        return (
          <li key={r.id} className="rounded-md border border-border/60 p-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{direction === 'from' ? `De ${otherName}` : `Para ${otherName}`}</span>
              <span>{format(new Date(r.created_at), 'dd/MM/yyyy')}</span>
            </div>
            <p className="text-sm mt-1"><span className="mr-1">{meta.emoji}</span>{r.message}</p>
          </li>
        );
      })}
    </ul>
  );
};

export default MyKudosSection;
