import { describe, it, expect } from 'vitest';
import { camposDesdeCertificado, normalizarFecha, buscarEmpleada } from './imssCertificado';

describe('certificado IMSS', () => {
  it('convierte 28/10/2026 a 2026-10-28', () => expect(normalizarFecha('28/10/2026')).toBe('2026-10-28'));
  it('une serie y folio y lee 84 días de maternidad', () => {
    const c = camposDesdeCertificado({ serie: 'ms', folio: '667629', dias_autorizados: '84', ramo: 'Maternidad', fecha_inicio: '28/10/2026' });
    expect(c).toEqual({ folio: 'MS 667629', fecha_inicio: '2026-10-28', dias: '84', esMaternidad: true });
  });
  it('marca que no es maternidad si el ramo es enfermedad general', () =>
    expect(camposDesdeCertificado({ ramo: 'Enfermedad general' }).esMaternidad).toBe(false));
  it('encuentra a la empleada por nombre', () => {
    const lista = [{ id: '1', nombre: 'Andrea', apellido: 'Sánchez Hernández' }, { id: '2', nombre: 'Daniela', apellido: 'Ruelas' }];
    expect(buscarEmpleada(lista, { nombre_asegurada: 'ANDREA SANCHEZ HERNANDEZ AGUILAR' })?.id).toBe('1');
  });
});
