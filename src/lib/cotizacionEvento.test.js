import { describe, expect, it } from 'bun:test';
import {
  PEDIDO_POR_ENCARGO,
  cotizacionCerrada,
  cotizacionSellos,
  cotizacionClienteDetalle,
  cotizacionClienteNombre,
  cotizacionTitulo,
  formatHora12,
  hora12Partes,
  hora24DesdePartes,
  isPedidoPorEncargo,
  validarContactoCotizacion,
} from './cotizacionEvento.ts';

describe('Pedido por Encargo', () => {
  it('reconoce únicamente el tipo elegido', () => {
    expect(isPedidoPorEncargo(PEDIDO_POR_ENCARGO)).toBe(true);
    expect(isPedidoPorEncargo('Coffee Break')).toBe(false);
  });

  it('usa el nombre y celular de la cotización sin crear un cliente permanente', () => {
    const row = { tipo_evento: PEDIDO_POR_ENCARGO, cliente_nombre: 'Ana López', cliente_telefono: '55 1234 5678', cotizacion_clientes: null };
    expect(cotizacionClienteNombre(row)).toBe('Ana López');
    expect(cotizacionClienteDetalle(row)).toBe('55 1234 5678');
  });

  it('conserva empresa y contacto en los demás eventos', () => {
    const row = { tipo_evento: 'Comida', cotizacion_clientes: { empresa: 'Empresa SA', contacto_nombre: 'Laura' } };
    expect(cotizacionClienteNombre(row)).toBe('Empresa SA');
    expect(cotizacionClienteDetalle(row)).toBe('Laura');
  });

  it('exige nombre y celular para un pedido sin cliente registrado', () => {
    expect(validarContactoCotizacion({ tipoEvento: PEDIDO_POR_ENCARGO, clienteNombre: '', clienteTelefono: '' })).toBe('Escribe el nombre de la persona');
    expect(validarContactoCotizacion({ tipoEvento: PEDIDO_POR_ENCARGO, clienteNombre: 'Ana', clienteTelefono: '' })).toBe('Escribe el celular de contacto');
    expect(validarContactoCotizacion({ tipoEvento: PEDIDO_POR_ENCARGO, clienteNombre: 'Ana', clienteTelefono: '55 1234 5678' })).toBeNull();
  });

  it('mantiene el cliente registrado obligatorio para los demás eventos', () => {
    expect(validarContactoCotizacion({ tipoEvento: 'Comida', clienteId: '' })).toBe('Selecciona un cliente');
    expect(validarContactoCotizacion({ tipoEvento: 'Comida', clienteId: 'cliente-1' })).toBeNull();
  });

  it('no agrega número de personas al título de un pedido', () => {
    expect(cotizacionTitulo(PEDIDO_POR_ENCARGO, 1)).toBe('PRESUPUESTO — Pedido por Encargo');
    expect(cotizacionTitulo('Comida', 25)).toBe('PRESUPUESTO SERVICIO — Comida 25 PAX');
  });

  it('un giro que cotiza pedidos no lleva personas en el título', () => {
    expect(cotizacionTitulo('Mayoreo', 1, false)).toBe('PRESUPUESTO — Mayoreo');
    expect(cotizacionTitulo('', 1, false)).toBe('PRESUPUESTO — Cotización');
  });
});

describe('hora en formato de 12 horas', () => {
  it.each([
    ['00:00', '12', '00', 'AM', '12:00 a. m.'],
    ['09:05', '09', '05', 'AM', '09:05 a. m.'],
    ['12:00', '12', '00', 'PM', '12:00 p. m.'],
    ['13:30', '01', '30', 'PM', '01:30 p. m.'],
    ['23:59', '11', '59', 'PM', '11:59 p. m.'],
  ])('%s se presenta y edita en AM/PM', (guardada, hora, minuto, periodo, visible) => {
    expect(hora12Partes(guardada)).toEqual({ hora, minuto, periodo });
    expect(formatHora12(guardada)).toBe(visible);
    expect(hora24DesdePartes({ hora, minuto, periodo })).toBe(guardada);
  });

  it('acepta los segundos que devuelve la base y permite dejar la hora vacía', () => {
    expect(formatHora12('18:45:00')).toBe('06:45 p. m.');
    expect(hora24DesdePartes({ hora: '', minuto: '00', periodo: 'AM' })).toBe('');
    expect(formatHora12(null)).toBe('—');
  });
});

describe('Cerrar cotización', () => {
  it('solo el estado cerrada bloquea la edición definitiva', () => {
    expect(cotizacionCerrada('cerrada')).toBe(true);
    expect(cotizacionCerrada('borrador')).toBe(false);
    expect(cotizacionCerrada('enviada')).toBe(false);
  });

  it('al cerrarla el PDF sale sin marca de agua ni banner', () => {
    expect(cotizacionSellos('cerrada', 'Coffee Break')).toEqual({ marcaAgua: false, banner: false });
    expect(cotizacionSellos('cerrada', PEDIDO_POR_ENCARGO)).toEqual({ marcaAgua: false, banner: false });
  });

  it('un borrador conserva la marca de agua, y el banner superior no sale en pedidos por encargo', () => {
    expect(cotizacionSellos('borrador', 'Coffee Break')).toEqual({ marcaAgua: true, banner: true });
    expect(cotizacionSellos('borrador', PEDIDO_POR_ENCARGO)).toEqual({ marcaAgua: true, banner: false });
    expect(cotizacionSellos(undefined, PEDIDO_POR_ENCARGO)).toEqual({ marcaAgua: true, banner: false });
  });
});
