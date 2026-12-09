import { describe, expect, test } from 'bun:test';
import { canManageProviders, providerContactPayload, validateProviderContact } from './providerPermissions.ts';

describe('Guía de Proveedores: editar y borrar', () => {
  test('un administrador puede administrar los contactos', () => {
    expect(canManageProviders({ isAdmin: true })).toBe(true);
  });
  test('un empleado no puede administrar ni los contactos que agregó', () => {
    expect(canManageProviders({ isAdmin: false, isEmployee: true, isCreator: true })).toBe(false);
  });
  test('RRHH no puede administrar contactos sin rol admin', () => {
    expect(canManageProviders({ isAdmin: false, isHR: true, isCreator: true })).toBe(false);
  });
});

describe('Guía de Proveedores: campos obligatorios', () => {
  test('basta profesión y nombre: correo, celular y nota son opcionales', () => {
    expect(validateProviderContact({ profesion: 'Plomero', nombre: 'Luis', email: '', celular: '', nota: '' })).toBeNull();
  });
  test('un contacto sin correo se guarda con el correo vacío', () => {
    const p = providerContactPayload({ profesion: 'Plomero', nombre: 'Luis', email: '', celular: '5512345678', nota: '' });
    expect(p.email).toBeNull();
    expect(p.celular).toBe('5512345678');
    expect(p.nota).toBeNull();
  });
  test('falta de nombre se rechaza', () => {
    expect(validateProviderContact({ profesion: 'Plomero', nombre: '  ', email: 'a@b.co', celular: '', nota: '' })).toBe('Profesión y nombre son obligatorios');
  });
  test('un correo mal escrito se rechaza', () => {
    expect(validateProviderContact({ profesion: 'Plomero', nombre: 'Luis', email: 'luis@', celular: '', nota: '' })).toBe('El correo no es válido');
  });
});
