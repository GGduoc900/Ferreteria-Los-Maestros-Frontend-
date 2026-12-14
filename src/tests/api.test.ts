import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedProducts } from '../data/seedProducts';
import { mensajesApi } from '../services/mensajeService';
import { pedidosApi } from '../services/pedidoService';
import { iniciarSesionDePrueba } from './sesionPrueba';

/**
 * Contrato con los microservicios: rutas, métodos, cabecera Authorization y cuerpos JSON que el
 * frontend envía a ventas (3003), pagos (3004) y notificaciones (3006) a través del proxy de Vite.
 */
type Llamada = [string, RequestInit];

let fetchMock: ReturnType<typeof vi.fn>;
const responder = (cuerpo: unknown, estado = 200) =>
  fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado })));
const llamada = (n = 0) => fetchMock.mock.calls[n] as Llamada;
const cuerpo = (n = 0) => JSON.parse(String(llamada(n)[1].body)) as Record<string, unknown>;
const headers = (n = 0) => llamada(n)[1].headers as Record<string, string>;

beforeEach(() => {
  fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 200 })));
  vi.stubGlobal('fetch', fetchMock);
  iniciarSesionDePrueba('CLIENTE');
});
afterEach(() => vi.unstubAllGlobals());

describe('Ventas (pedidos)', () => {
  it('crear: POST /ventas con JWT, solo códigos y cantidades (nunca precios), cliente y entrega', async () => {
    responder({ id: 1, folio: 'B-000001' }, 201);
    const p = seedProducts[0];
    await pedidosApi.crear([{ product: p, cantidad: 3 }], {
      nombre: ' Ana ', telefono: '+56 9 1234 5678',
      entrega: { tipo: 'DESPACHO', direccion: ' Av. del Mar 1 ', comuna: 'La Serena' }, notas: '  ',
    });
    expect(llamada()[0]).toBe('/api/ventas/ventas');
    expect(llamada()[1].method).toBe('POST');
    expect(headers().Authorization).toMatch(/^Bearer /);
    expect(cuerpo()).toEqual({
      items: [{ codigo: p.codigo, cantidad: 3 }],
      cliente: { nombre: 'Ana', telefono: '+56 9 1234 5678' },
      entrega: { tipo: 'DESPACHO', direccion: 'Av. del Mar 1', comuna: 'La Serena' },
    });
    expect(JSON.stringify(cuerpo())).not.toContain('precio');
  });

  it('retiro: no envía dirección ni comuna', async () => {
    responder({ id: 1 }, 201);
    await pedidosApi.crear([{ product: seedProducts[0], cantidad: 1 }], {
      nombre: 'Ana', telefono: '', entrega: { tipo: 'RETIRO', direccion: 'x', comuna: 'y' },
    });
    expect(cuerpo().entrega).toEqual({ tipo: 'RETIRO' });
  });

  it('consultas y cambios de estado usan las rutas de ventas', async () => {
    await pedidosApi.listar('PAGADA');
    await pedidosApi.obtener(5);
    await pedidosApi.anular(5, 'Me equivoqué');
    await pedidosApi.cambiarEstado(5, 'EN_PREPARACION', 'Mañana');
    await pedidosApi.resumen();
    await pedidosApi.opcionesEntrega();
    expect(fetchMock.mock.calls.map((c) => [(c[1] as RequestInit).method, c[0]])).toEqual([
      ['GET', '/api/ventas/ventas?estado=PAGADA'],
      ['GET', '/api/ventas/ventas/5'],
      ['POST', '/api/ventas/ventas/5/anular'],
      ['PUT', '/api/ventas/ventas/5/estado'],
      ['GET', '/api/ventas/ventas/resumen'],
      ['GET', '/api/ventas/ventas/opciones-entrega'],
    ]);
    expect(cuerpo(2)).toEqual({ motivo: 'Me equivoqué' });
    expect(cuerpo(3)).toEqual({ estado: 'EN_PREPARACION', motivo: 'Mañana' });
    // Las opciones de entrega son públicas: no se envía el token
    expect(headers(5).Authorization).toBeUndefined();
  });

  it('obtener: un 404 se traduce en "no existe" (undefined)', async () => {
    responder({ error: 'Venta no encontrada', estado: 404 }, 404);
    expect(await pedidosApi.obtener(99)).toBeUndefined();
  });

  it('muestra el mensaje de error del backend (ej. stock insuficiente)', async () => {
    responder({ error: 'Stock insuficiente para Cemento', estado: 409 }, 409);
    await expect(pedidosApi.crear([{ product: seedProducts[0], cantidad: 1 }], {
      nombre: 'Ana', telefono: '', entrega: { tipo: 'RETIRO' },
    })).rejects.toMatchObject({ estado: 409, message: 'Stock insuficiente para Cemento' });
  });
});

describe('Pagos', () => {
  it('pagar con tarjeta: POST /pagos con los últimos 4 dígitos (sin número completo ni CVV)', async () => {
    responder({ id: 1, estado: 'APROBADO' }, 201);
    await pedidosApi.pagar(7, { metodo: 'TARJETA_CREDITO', monto: 15990, tarjeta: { numero: '4242 4242 4242 4242', marca: 'Visa', cuotas: 6 } });
    expect(llamada()[0]).toBe('/api/pagos/pagos');
    expect(cuerpo()).toEqual({ idVenta: 7, metodo: 'TARJETA_CREDITO', monto: 15990, tarjeta: { ultimos4: '4242', marca: 'Visa', cuotas: 6 } });
  });

  it('débito siempre 1 cuota; transferencia sin datos de tarjeta', async () => {
    await pedidosApi.pagar(7, { metodo: 'TARJETA_DEBITO', tarjeta: { numero: '5555555555554444', cuotas: 6 } });
    await pedidosApi.pagar(7, { metodo: 'TRANSFERENCIA', referencia: ' 123 ' });
    expect(cuerpo(0).tarjeta).toEqual({ ultimos4: '4444', cuotas: 1 });
    expect(cuerpo(1)).toEqual({ idVenta: 7, metodo: 'TRANSFERENCIA', referencia: '123' });
  });

  it('pagos de un pedido y confirmación del ADMIN', async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response('[]', { status: 200 })));
    await pedidosApi.pagosDe(7);
    await pedidosApi.confirmarPago(3, 'RECHAZADO', 'No llegó');
    expect(llamada(0)[0]).toBe('/api/pagos/pagos?idVenta=7');
    expect(llamada(1)[0]).toBe('/api/pagos/pagos/3/estado');
    expect(llamada(1)[1].method).toBe('PUT');
    expect(cuerpo(1)).toEqual({ estado: 'RECHAZADO', motivo: 'No llegó' });
  });
});

describe('Notificaciones (bandeja del ADMIN)', () => {
  beforeEach(() => iniciarSesionDePrueba('ADMIN'));

  it('listar con filtro y búsqueda; resumen; detalle', async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response('[]', { status: 200 })));
    await mensajesApi.listar('RECIBIDA', ' cemento ');
    await mensajesApi.resumen();
    await mensajesApi.detalle(4);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      '/api/notificaciones/contacto?estado=RECIBIDA&q=cemento',
      '/api/notificaciones/contacto/resumen',
      '/api/notificaciones/contacto/4',
    ]);
    expect(headers(0).Authorization).toMatch(/^Bearer /);
  });

  it('responder: POST /contacto/{id}/respuestas con asunto, mensaje y si se cita el original', async () => {
    responder({ consulta: {}, respuestas: [] }, 201);
    await mensajesApi.responder(4, { asunto: ' Re: Hola ', mensaje: ' Gracias \n', citarOriginal: false });
    expect(llamada()[0]).toBe('/api/notificaciones/contacto/4/respuestas');
    expect(llamada()[1].method).toBe('POST');
    expect(cuerpo()).toEqual({ asunto: 'Re: Hola', mensaje: 'Gracias', citarOriginal: false });
  });

  it('marcar estado: PUT /contacto/{id}', async () => {
    await mensajesApi.marcar(4, 'ARCHIVADA');
    expect(llamada()[1].method).toBe('PUT');
    expect(cuerpo()).toEqual({ estado: 'ARCHIVADA' });
  });

  it('si el SMTP falla (503) se muestra el motivo que envía notificaciones', async () => {
    responder({ error: 'No se pudo enviar el correo: Authentication failed. Intenta nuevamente.', estado: 503 }, 503);
    await expect(mensajesApi.responder(4, { mensaje: 'Hola' })).rejects.toThrow(/Authentication failed/);
  });

  it('detalle inexistente (404) → undefined', async () => {
    responder({ error: 'Consulta no encontrada' }, 404);
    expect(await mensajesApi.detalle(999)).toBeUndefined();
  });
});
