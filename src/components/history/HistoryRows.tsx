import { memo } from 'react';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { cn } from '@/lib/utils';
import { historyMoney, historyDate, salaryDiff, estadoTone, estadoLabel, vacationStatus, vacationRange } from '@/lib/historyView';

// Filas memoizadas del historial: solo se vuelven a dibujar si cambia su registro. Solo presentación.
export interface SalaryRowData {
  id: string; fecha: string; estado: string; salario_anterior: number; salario_nuevo: number;
  bono_puntualidad_anterior: number; bono_productividad_anterior: number; bono_puntualidad_nuevo: number; bono_productividad_nuevo: number;
  employees: { nombre: string; apellido: string };
}
export interface VacationRowData {
  id: string; fecha_inicio: string; fecha_fin: string; dias: number; pagadas: boolean; estado: string;
  employees: { nombre: string; apellido: string; puesto: string; sucursal: string };
}
type RowProps<T> = { item: T; onOpen: (item: T) => void };
const typedMemo: <C>(component: C) => C = memo;

export const SalaryItem = typedMemo(function SalaryItem<T extends SalaryRowData>({ item: change, onOpen }: RowProps<T>) {
  const d = salaryDiff(change);
  return <li>
    <button type="button" onClick={() => onOpen(change)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{change.employees.nombre} {change.employees.apellido}</p><p className="text-xs text-muted-foreground">{historyDate(change.fecha)}</p><StatusIndicator tone={estadoTone(change.estado)}>{estadoLabel(change.estado)}</StatusIndicator></div>
      <div className="shrink-0 text-right"><p className="font-semibold tabular-nums">{historyMoney(d.totalNuevo)}</p><p className={cn('text-xs tabular-nums', d.diferencia >= 0 ? 'text-primary' : 'text-destructive')}>{d.diferencia >= 0 ? '+' : ''}{historyMoney(d.diferencia)}</p></div>
    </button></li>;
});

export const SalaryRow = typedMemo(function SalaryRow<T extends SalaryRowData>({ item: change, onOpen }: RowProps<T>) {
  const d = salaryDiff(change);
  return <tr onClick={() => onOpen(change)} className="cursor-pointer hover:bg-muted/40">
    <td className="px-4 py-3 font-medium">{change.employees.nombre} {change.employees.apellido}</td>
    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{historyDate(change.fecha)}</td>
    <td className="px-3 py-3 text-right tabular-nums">{historyMoney(d.totalAnterior)}</td>
    <td className="px-3 py-3 text-right font-semibold tabular-nums">{historyMoney(d.totalNuevo)}</td>
    <td className={cn('px-3 py-3 text-right tabular-nums', d.diferencia >= 0 ? 'text-primary' : 'text-destructive')}>{d.diferencia >= 0 ? '+' : ''}{historyMoney(d.diferencia)}</td>
    <td className="px-3 py-3"><StatusIndicator tone={estadoTone(change.estado)}>{estadoLabel(change.estado)}</StatusIndicator></td>
  </tr>;
});

export const VacationItem = typedMemo(function VacationItem<T extends VacationRowData>({ item: vacation, onOpen }: RowProps<T>) {
  return <li>
    <button type="button" onClick={() => onOpen(vacation)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{vacation.employees.nombre} {vacation.employees.apellido}</p><p className="truncate text-xs text-muted-foreground">{vacationRange(vacation)} · {vacation.employees.sucursal}</p><StatusIndicator tone={estadoTone(vacation.estado)}>{vacationStatus(vacation)}</StatusIndicator></div>
      <span className="shrink-0 font-semibold tabular-nums">{vacation.dias} d</span>
    </button></li>;
});

export const VacationRow = typedMemo(function VacationRow<T extends VacationRowData>({ item: vacation, onOpen }: RowProps<T>) {
  return <tr onClick={() => onOpen(vacation)} className="cursor-pointer hover:bg-muted/40">
    <td className="px-4 py-3"><p className="font-medium">{vacation.employees.nombre} {vacation.employees.apellido}</p><p className="text-xs text-muted-foreground">{vacation.employees.puesto}</p></td>
    <td className="px-3 py-3 text-muted-foreground">{vacation.employees.sucursal}</td>
    <td className="whitespace-nowrap px-3 py-3">{vacationRange(vacation)}</td>
    <td className="px-3 py-3 text-right font-semibold tabular-nums">{vacation.dias}</td>
    <td className="px-3 py-3"><StatusIndicator tone={estadoTone(vacation.estado)}>{vacationStatus(vacation)}</StatusIndicator></td>
  </tr>;
});
