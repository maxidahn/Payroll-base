import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const sessionJson = process.env.LOVABLE_BROWSER_SUPABASE_SESSION_JSON;
const integration = sessionJson ? test : test.skip;

integration('eliminar un ticket borra sus artículos y reparto sin dejar filas huérfanas', async () => {
  const env = readFileSync('.env', 'utf8');
  const value = (key) => env.match(new RegExp(`^${key}=["']?([^"'\\n]+)`, 'm'))?.[1];
  const session = JSON.parse(sessionJson || '{}');
  const sb = createClient(value('VITE_SUPABASE_URL'), value('VITE_SUPABASE_PUBLISHABLE_KEY'), {
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: ticket, error } = await sb.from('purchase_tickets').insert({
    proveedor: 'PRUEBA AUTOMÁTICA ELIMINACIÓN', fecha_ticket: '2026-10-22', total: 12,
    sucursal: 'Tlalpan', capturado_por_user: session.user.id, numero_ticket: `T${Date.now()}`,
  }).select('id').single();
  expect(error).toBeNull();
  if (!ticket) throw new Error('No se creó el ticket temporal');
  try {
    const lines = await sb.from('purchase_ticket_items').insert({ ticket_id: ticket.id, descripcion: 'Prueba', cantidad: 1, importe: 12, orden: 0 });
    const splits = await sb.from('purchase_ticket_allocations').insert({ ticket_id: ticket.id, sucursal: 'Tlalpan', porcentaje: 100, importe: 12 });
    expect(lines.error).toBeNull(); expect(splits.error).toBeNull();
    for (const table of ['purchase_ticket_items', 'purchase_ticket_allocations']) {
      const before = await sb.from(table).select('id', { count: 'exact', head: true }).eq('ticket_id', ticket.id);
      expect(before.count).toBe(1);
    }
    const deleted = await sb.rpc('delete_purchase_ticket_complete', { p_ticket_id: ticket.id });
    expect(deleted.error).toBeNull();
    for (const [table, column] of [['purchase_tickets', 'id'], ['purchase_ticket_items', 'ticket_id'], ['purchase_ticket_allocations', 'ticket_id']]) {
      const after = await sb.from(table).select('id', { count: 'exact', head: true }).eq(column, ticket.id);
      expect(after.error).toBeNull(); expect(after.count).toBe(0);
    }
  } finally { await sb.from('purchase_tickets').delete().eq('id', ticket.id); }
});