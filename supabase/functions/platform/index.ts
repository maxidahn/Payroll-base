// Puerta de plataforma de ESTA instalación: lo único que Note Solutions (HQ) puede pedirle.
// HQ la llama en https://<instalación>/api/platform/... con cada petición firmada con el secreto
// de plataforma de esta instalación (PLATFORM_SECRET). No hay otra forma de entrar: HQ no tiene
// usuario en la aplicación ni acceso a la base.
//
//   GET    /api/platform/health               ¿está sana?
//   GET    /api/platform/instance             estado actual
//   POST   /api/platform/instance             vincula con la suscripción y crea al primer administrador
//   PATCH  /api/platform/instance             cambia el estado de la suscripción
//   POST   /api/platform/instance/admin-link  enlace para que el administrador defina su contraseña
//   GET    /api/platform/instance/usage       números de uso
//   GET    /api/platform/instance/export      copia completa de los datos del cliente
//   DELETE /api/platform/instance             confirma que se puede destruir (exige CANCELADA)
//
// Sin dependencias externas: arranca aunque la instalación no tenga salida a internet.
import { sha256Hex, verificar } from './firma.ts';

const SECRETO = Deno.env.get('PLATFORM_SECRET') ?? '';
const INTERNA = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const CLAVE_SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const URL_PUBLICA = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '');
const VERSION = (Deno.env.get('RAILWAY_GIT_COMMIT_SHA') ?? Deno.env.get('VERSION') ?? 'desconocida').slice(0, 12);

const ESTADOS = ['PRUEBA', 'ACTIVA', 'GRACIA', 'SUSPENDIDA', 'BLOQUEADA', 'CANCELADA'];
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class Fallo extends Error {
  constructor(public status: number, public codigo: string, mensaje: string) {
    super(mensaje);
  }
}

const json = (cuerpo: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });

const servicio = { apikey: CLAVE_SERVICIO, Authorization: `Bearer ${CLAVE_SERVICIO}`, 'Content-Type': 'application/json' };

/** Llama a una función del esquema «plataforma» de la base. */
async function base<T = unknown>(funcion: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`${INTERNA}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: { ...servicio, 'Content-Profile': 'plataforma' },
    body: JSON.stringify(args),
  });
  const txt = await r.text();
  if (!r.ok) {
    let mensaje = txt.slice(0, 300);
    try {
      mensaje = JSON.parse(txt).message ?? mensaje;
    } catch { /* se queda el texto */ }
    if (mensaje === 'ya_vinculada') throw new Fallo(409, 'already_linked', 'Esta instalación ya está vinculada con otra suscripción');
    if (mensaje === 'referencia_distinta') throw new Fallo(409, 'hq_ref_mismatch', 'La referencia no coincide con la de esta instalación');
    if (mensaje === 'no_cancelada') throw new Fallo(409, 'not_cancelled', 'La suscripción debe estar CANCELADA para eliminar la instalación');
    if (mensaje === 'lista_para_eliminar') throw new Fallo(409, 'ready_to_destroy', 'La instalación ya quedó cerrada para eliminarse');
    console.error(`plataforma.${funcion} falló (${r.status}): ${mensaje}`);
    throw new Fallo(502, 'database', 'La base de la instalación no respondió como se esperaba');
  }
  return (txt ? JSON.parse(txt) : null) as T;
}

/** Llama a la administración de cuentas (inicio de sesión) de la instalación. */
async function cuentas(ruta: string, cuerpo: unknown): Promise<{ ok: boolean; status: number; datos: Record<string, unknown> }> {
  const r = await fetch(`${INTERNA}/auth/v1/admin/${ruta}`, { method: 'POST', headers: servicio, body: JSON.stringify(cuerpo) });
  const datos = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, datos };
}

function claveInicial(): string {
  // Nadie la conoce ni se devuelve: el administrador define la suya con el enlace.
  const b = crypto.getRandomValues(new Uint8Array(24));
  return `Aa1!${btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_')}`;
}

type Usuario = { id: string; email: string; yaEntro: boolean; esAdmin: boolean };

const fecha = (v: unknown, campo: string): string | null => {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) throw new Fallo(400, 'invalid', `Fecha inválida en ${campo}`);
  return new Date(v).toISOString();
};

async function vincular(cuerpo: Record<string, unknown>) {
  const admin = (cuerpo.admin ?? {}) as Record<string, unknown>;
  const correo = String(admin.email ?? '').trim().toLowerCase();
  const hqRef = String(cuerpo.hqRef ?? '').trim();
  if (!hqRef) throw new Fallo(400, 'invalid', 'Falta hqRef');
  if (!CORREO.test(correo)) throw new Fallo(400, 'invalid', 'Falta el correo del administrador o no es válido');
  if (cuerpo.status !== undefined && !ESTADOS.includes(String(cuerpo.status))) throw new Fallo(400, 'invalid', 'Estado desconocido');

  const instancia = await base('vincular', {
    p_hq_ref: hqRef,
    p_nombre: typeof cuerpo.name === 'string' ? cuerpo.name.trim() : null,
    p_estado: cuerpo.status ?? null,
    p_plan: cuerpo.plan ?? null,
    p_prueba_hasta: fecha(cuerpo.trialEndsAt, 'trialEndsAt'),
    p_pagado_hasta: fecha(cuerpo.paidUntil, 'paidUntil'),
  });

  let usuario = await base<Usuario | null>('usuario', { p_correo: correo });
  let creado = false;
  if (!usuario) {
    const nombre = typeof admin.name === 'string' ? admin.name.trim() : '';
    const alta = await cuentas('users', {
      email: correo,
      password: claveInicial(),
      email_confirm: true,
      user_metadata: nombre ? { full_name: nombre } : {},
    });
    if (!alta.ok) {
      console.error('No se pudo crear al administrador', alta.status, alta.datos);
      throw new Fallo(502, 'auth', 'No se pudo crear la cuenta del administrador');
    }
    usuario = { id: String(alta.datos.id), email: correo, yaEntro: false, esAdmin: false };
    creado = true;
  }
  if (!usuario.esAdmin) await base('hacer_admin', { p_usuario: usuario.id });
  await base('anotar', { p_accion: 'vincular', p_detalle: { hqRef, admin: correo, adminCreado: creado, estado: cuerpo.status ?? null } });

  return {
    instance: instancia,
    admin: { id: usuario.id, email: usuario.email, created: creado, hasSignedIn: usuario.yaEntro },
    url: URL_PUBLICA || null,
  };
}

async function cambiarEstado(cuerpo: Record<string, unknown>) {
  const cambios: Record<string, unknown> = {};
  if (cuerpo.status !== undefined) {
    if (!ESTADOS.includes(String(cuerpo.status))) throw new Fallo(400, 'invalid', 'Estado desconocido');
    cambios.status = cuerpo.status;
  }
  if (cuerpo.note !== undefined) cambios.note = cuerpo.note === null ? null : String(cuerpo.note).slice(0, 500);
  if (cuerpo.plan !== undefined) cambios.plan = cuerpo.plan === null ? null : String(cuerpo.plan).slice(0, 100);
  if (cuerpo.trialEndsAt !== undefined) cambios.trialEndsAt = fecha(cuerpo.trialEndsAt, 'trialEndsAt');
  if (cuerpo.paidUntil !== undefined) cambios.paidUntil = fecha(cuerpo.paidUntil, 'paidUntil');
  if (!Object.keys(cambios).length) throw new Fallo(400, 'invalid', 'No hay nada que cambiar');
  const instancia = await base('cambiar_estado', { p_cambios: cambios });
  await base('anotar', { p_accion: 'cambiar_estado', p_detalle: cambios });
  return { instance: instancia };
}

async function enlaceAdmin(cuerpo: Record<string, unknown>) {
  const correo = String(cuerpo.email ?? '').trim().toLowerCase();
  if (!CORREO.test(correo)) throw new Fallo(400, 'invalid', 'Falta el correo del administrador o no es válido');
  if (!URL_PUBLICA) throw new Fallo(503, 'not_configured', 'La instalación no conoce su dirección pública (APP_URL)');
  const usuario = await base<Usuario | null>('usuario', { p_correo: correo });
  if (!usuario || !usuario.esAdmin) throw new Fallo(404, 'not_found', 'No hay un administrador con ese correo');
  // Desde que el administrador entra por primera vez, la cuenta es solo suya: HQ ya no puede
  // generar enlaces de acceso y él recupera su contraseña desde la pantalla de inicio.
  if (usuario.yaEntro) throw new Fallo(409, 'already_active', 'El administrador ya inició sesión; debe usar «Olvidé mi contraseña»');
  const r = await cuentas('generate_link', { type: 'recovery', email: correo, redirect_to: `${URL_PUBLICA}/reset-password` });
  const enlace = r.datos.action_link;
  if (!r.ok || typeof enlace !== 'string') {
    console.error('No se pudo generar el enlace', r.status, r.datos);
    throw new Fallo(502, 'auth', 'No se pudo generar el enlace');
  }
  await base('anotar', { p_accion: 'enlace_admin', p_detalle: { admin: correo } });
  return { email: correo, link: enlace, expiresInHours: 24 };
}

async function confirmarEliminacion(cuerpo: Record<string, unknown>) {
  const instancia = await base('confirmar_eliminacion', { p_hq_ref: String(cuerpo.confirmHqRef ?? '') });
  const uso = await base('uso');
  await base('anotar', { p_accion: 'confirmar_eliminacion', p_detalle: {} });
  // Los datos viven en el proyecto de esta instalación: se borran al destruirlo, y eso lo hace HQ.
  return { deleted: false, readyToDestroy: true, instance: instancia, usage: uso };
}

async function atender(metodo: string, sub: string, cuerpo: Record<string, unknown>): Promise<{ status: number; datos: unknown; guardar: boolean }> {
  const ruta = `${metodo} ${sub}`;
  switch (ruta) {
    case 'GET /health': {
      const s = await base<Record<string, unknown>>('salud');
      return { status: 200, datos: { ok: true, version: VERSION, ...s }, guardar: false };
    }
    case 'GET /instance':
      return { status: 200, datos: { instance: await base('ver') }, guardar: false };
    case 'POST /instance':
      return { status: 201, datos: await vincular(cuerpo), guardar: true };
    case 'PATCH /instance':
      return { status: 200, datos: await cambiarEstado(cuerpo), guardar: true };
    case 'POST /instance/admin-link':
      // No se guarda: el enlace es de un solo uso y no debe quedar escrito en ningún lado.
      return { status: 200, datos: await enlaceAdmin(cuerpo), guardar: false };
    case 'GET /instance/usage':
      return { status: 200, datos: await base('uso'), guardar: false };
    case 'GET /instance/export': {
      const copia = await base('exportar');
      await base('anotar', { p_accion: 'exportar', p_detalle: {} });
      return { status: 200, datos: copia, guardar: false };
    }
    case 'DELETE /instance':
      return { status: 200, datos: await confirmarEliminacion(cuerpo), guardar: true };
    default:
      throw new Fallo(404, 'not_found', 'Ruta de plataforma desconocida');
  }
}

Deno.serve(async (req: Request) => {
  try {
    if (!SECRETO || !INTERNA || !CLAVE_SERVICIO) throw new Fallo(503, 'not_configured', 'Esta instalación no tiene configurada la puerta de plataforma');

    const metodo = req.method.toUpperCase();
    // Llega como /platform/<algo> (la puerta web quita /api); HQ firmó /api/platform/<algo>.
    const sub = new URL(req.url).pathname.replace(/^\/platform/, '').replace(/\/$/, '') || '/';
    const crudo = await req.text();
    if (crudo.length > 100_000) throw new Fallo(413, 'too_large', 'Petición demasiado grande');

    const v = await verificar(
      SECRETO,
      {
        timestamp: req.headers.get('x-platform-timestamp'),
        firma: req.headers.get('x-platform-signature'),
        metodo,
        ruta: `/api/platform${sub}`,
        cuerpo: crudo,
      },
      Math.floor(Date.now() / 1000),
    );
    if (!v.ok) throw new Fallo(401, v.error, v.mensaje);

    let cuerpo: Record<string, unknown> = {};
    if (crudo) {
      try {
        const p = JSON.parse(crudo);
        if (p && typeof p === 'object' && !Array.isArray(p)) cuerpo = p;
        else throw new Error('no es un objeto');
      } catch {
        throw new Fallo(400, 'invalid', 'El cuerpo debe ser un objeto JSON');
      }
    }

    if (metodo === 'GET') {
      const r = await atender(metodo, sub, cuerpo);
      return json(r.datos, r.status);
    }

    const clave = req.headers.get('idempotency-key') ?? '';
    if (!clave || clave.length > 200) throw new Fallo(400, 'idempotency_key_required', 'Falta Idempotency-Key');
    const huella = await sha256Hex(`${metodo}\n${sub}\n${crudo}`);
    const previa = await base<{ huella: string; status: number; respuesta: unknown } | null>('respuesta_previa', { p_clave: clave });
    if (previa) {
      if (previa.huella !== huella) throw new Fallo(409, 'idempotency_conflict', 'Esa Idempotency-Key ya se usó con otra petición');
      return json(previa.respuesta, previa.status, { 'Idempotent-Replay': 'true' });
    }

    const r = await atender(metodo, sub, cuerpo);
    if (r.guardar) await base('guardar_respuesta', { p_clave: clave, p_huella: huella, p_status: r.status, p_respuesta: r.datos });
    return json(r.datos, r.status);
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.codigo, message: e.message }, e.status);
    console.error('Error en la puerta de plataforma', e);
    return json({ error: 'internal', message: 'Error interno de la instalación' }, 500);
  }
});
