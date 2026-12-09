import { it, expect } from 'vitest';
import { sortMenu } from './menuOrder';
it('Inicio primero y el resto alfabético', () => {
  expect(sortMenu([{label:'Tareas'},{label:'Inicio'},{label:'Asistencia'},{label:'Él'}]).map(i=>i.label)).toEqual(['Inicio','Asistencia','Él','Tareas']);
});
