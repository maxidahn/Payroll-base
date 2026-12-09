import { PageHeader, AdminVisualContext } from '@/components/admin/PageHeader';
import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, ArrowLeft, Edit, Users, Mail, Phone } from 'lucide-react';
import { QuickSheet, QuickDetails, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { supabase } from '@/integrations/supabase/client';
import ClienteDialog, { type ClienteForm } from '@/components/cotizaciones/ClienteDialog';

interface Row extends ClienteForm { id: string; cot_count?: number; }

const CotizacionClientes = () => {
  const navigate = useNavigate();
  const adminVisual = useContext(AdminVisualContext);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  const load = async () => {
    const { data: cs } = await supabase.from('cotizacion_clientes').select('*').order('empresa');
    const { data: counts } = await supabase.from('cotizaciones').select('cliente_id');
    const map: Record<string, number> = {};
    (counts || []).forEach((c: any) => { if (c.cliente_id) map[c.cliente_id] = (map[c.cliente_id] || 0) + 1; });
    setRows(((cs as any[]) || []).map((c) => ({ ...c, cot_count: map[c.id] || 0 })));
  };

  useEffect(() => { load(); }, []);

  const filtered = rows.filter((r) =>
    !search.trim() || r.empresa.toLowerCase().includes(search.toLowerCase()) || r.contacto_email.toLowerCase().includes(search.toLowerCase())
  );

  type K = 'empresa' | 'contacto_nombre' | 'contacto_email' | 'cot_count';
  const [sort, setSort] = useState<SortState<K>>({ key: 'empresa', direction: 'asc' });
  const [quick, setQuick] = useState<Row | null>(null);
  const onSort = (k: K) => setSort(s => toggleSort(s, k));
  const sorted = useMemo(() => [...filtered].sort((a, b) => compareValues((a as any)[sort.key], (b as any)[sort.key]) * (sort.direction === 'asc' ? 1 : -1)), [filtered, sort]);

  if (!adminVisual) return (
    <div className="space-y-6">
      <PageHeader title={<>Clientes corporativos</>} leading={<><Button variant="ghost" size="icon" onClick={() => navigate('/cotizaciones')}><ArrowLeft className="h-4 w-4" /></Button></>} actions={<><Button onClick={() => { setEditing(null); setOpen(true); }} className="gap-2 bg-primary hover:bg-primary admin-touch"><Plus className="h-4 w-4" /> Nuevo cliente</Button></>} />

      <Card className="rounded-xl shadow-elev-sm">
        <CardContent className="pt-6 space-y-4">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9 admin-field" placeholder="Buscar por empresa o email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Empresa</TableHead><TableHead>Contacto</TableHead><TableHead>Email</TableHead><TableHead>Teléfono</TableHead><TableHead className="text-center"># Cotizaciones</TableHead><TableHead></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Sin clientes</TableCell></TableRow>
                ) : filtered.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => { setEditing(r); setOpen(true); }}>
                    <TableCell className="font-medium">{r.empresa}</TableCell>
                    <TableCell>{r.contacto_nombre}</TableCell>
                    <TableCell className="text-muted-foreground">{r.contacto_email}</TableCell>
                    <TableCell className="text-muted-foreground">{r.contacto_telefono || '—'}</TableCell>
                    <TableCell className="text-center">{r.cot_count}</TableCell>
                    <TableCell className="text-right"><Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ClienteDialog open={open} onOpenChange={setOpen} initial={editing} onSaved={load} />
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={<>Clientes corporativos</>} leading={<><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Volver a cotizaciones" onClick={() => navigate('/cotizaciones')}><ArrowLeft className="h-4 w-4" /></Button></>} actions={<><Button onClick={() => { setEditing(null); setOpen(true); }} className="w-full gap-2 admin-touch rounded-lg lg:w-auto"><Plus className="h-4 w-4" /> Nuevo cliente</Button></>} />

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-11 pl-9 text-base lg:text-sm admin-field rounded-lg" aria-label="Buscar clientes" placeholder="Buscar por empresa o email..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {sorted.length === 0 ? <EmptyState icon={Users} text="Sin clientes" /> : <>
        <ul className="space-y-2 lg:hidden">
          {sorted.map(r => <li key={r.id}>
            <button type="button" onClick={() => setQuick(r)} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-elev-sm">
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{r.empresa}</p><p className="truncate text-xs text-muted-foreground">{r.contacto_nombre} · {r.contacto_email}</p></div>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{r.cot_count} cot.</span>
            </button>
          </li>)}
        </ul>
        <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block">
          <table className="w-full text-sm">
            <thead className="border-b border-border"><tr>
              <SortHeader sort={sort} sortKey="empresa" onSort={onSort}>Empresa</SortHeader>
              <SortHeader sort={sort} sortKey="contacto_nombre" onSort={onSort}>Contacto</SortHeader>
              <SortHeader sort={sort} sortKey="contacto_email" onSort={onSort}>Email</SortHeader>
              <th className="px-3 text-left text-xs font-medium text-muted-foreground">Teléfono</th>
              <SortHeader sort={sort} sortKey="cot_count" onSort={onSort} className="text-center"># Cotizaciones</SortHeader>
              <th />
            </tr></thead>
            <tbody>{sorted.map(r => (
              <tr key={r.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/40" onClick={() => setQuick(r)}>
                <td className="px-3 py-3 font-medium">{r.empresa}</td>
                <td className="px-3 py-3">{r.contacto_nombre}</td>
                <td className="px-3 py-3 text-muted-foreground">{r.contacto_email}</td>
                <td className="px-3 py-3 text-muted-foreground">{r.contacto_telefono || '—'}</td>
                <td className="px-3 py-3 text-center tabular-nums">{r.cot_count}</td>
                <td className="px-3 py-2 text-right" onClick={e => e.stopPropagation()}><Button variant="ghost" size="icon" aria-label={`Editar ${r.empresa}`} onClick={() => { setEditing(r); setOpen(true); }}><Edit className="h-4 w-4" /></Button></td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </>}

      <QuickSheet open={!!quick} onClose={() => setQuick(null)} title={quick?.empresa} description={quick?.contacto_nombre}>
        {quick && <>
          <QuickDetails items={[
            ['Email', quick.contacto_email],
            ['Teléfono', quick.contacto_telefono || '—'],
            ['Cotizaciones', <span className="tabular-nums">{quick.cot_count}</span>],
          ]} />
          <div className="mt-6 grid gap-2">
            <Button className="h-11 rounded-lg" onClick={() => { setEditing(quick); setQuick(null); setOpen(true); }}><Edit className="mr-2 h-4 w-4" />Editar cliente</Button>
            {quick.contacto_email && <Button variant="outline" className="h-11 rounded-lg" asChild><a href={`mailto:${quick.contacto_email}`}><Mail className="mr-2 h-4 w-4" />Escribir correo</a></Button>}
            {quick.contacto_telefono && <Button variant="outline" className="h-11 rounded-lg" asChild><a href={`tel:${quick.contacto_telefono}`}><Phone className="mr-2 h-4 w-4" />Llamar</a></Button>}
          </div>
        </>}
      </QuickSheet>

      <ClienteDialog open={open} onOpenChange={setOpen} initial={editing} onSaved={load} />
    </div>
  );
};

export default CotizacionClientes;
