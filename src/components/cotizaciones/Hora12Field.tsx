import { hora12Partes, hora24DesdePartes, type Hora12Partes } from '@/lib/cotizacionEvento';

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

const horas = ['12', ...Array.from({ length: 11 }, (_, index) => String(index + 1).padStart(2, '0'))];
const minutos = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
const clase = 'admin-field h-10 w-full rounded-lg border border-input bg-background px-2 text-sm';

/** Selector explícito AM/PM: input[type=time] depende del idioma del navegador. */
const Hora12Field = ({ value, onChange, disabled = false }: Props) => {
  const partes = hora12Partes(value);
  const update = (next: Partial<Hora12Partes>) => onChange(hora24DesdePartes({ ...partes, ...next }));

  return (
    <div className="grid grid-cols-[1fr_1fr_1.15fr] gap-2">
      <select
        aria-label="Hora"
        className={clase}
        value={partes.hora}
        disabled={disabled}
        onChange={(event) => update({ hora: event.target.value })}
      >
        <option value="">hh</option>
        {horas.map((hora) => <option key={hora} value={hora}>{hora}</option>)}
      </select>
      <select
        aria-label="Minutos"
        className={clase}
        value={partes.minuto}
        disabled={disabled || !partes.hora}
        onChange={(event) => update({ minuto: event.target.value })}
      >
        {minutos.map((minuto) => <option key={minuto} value={minuto}>{minuto}</option>)}
      </select>
      <select
        aria-label="AM o PM"
        className={clase}
        value={partes.periodo}
        disabled={disabled || !partes.hora}
        onChange={(event) => update({ periodo: event.target.value as 'AM' | 'PM' })}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

export default Hora12Field;
