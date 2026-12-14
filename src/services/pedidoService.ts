/**
 * Pedidos y pagos. Mismo patrón Repository que los productos:
 *
 *  - pedidosApi:     microservicios de VENTAS (3003) y PAGOS (3004), con el JWT de la sesión.
 *  - pedidosMemoria: mismas reglas en memoria (pruebas y modo demo sin backend).
 *
 * Flujo de compra:
 *   1. crear(...)  → POST /ventas      inventario descuenta y reserva el stock; el pedido queda PENDIENTE_PAGO.
 *   2. pagar(...)  → POST /pagos       tarjeta: APROBADO (o RECHAZADO, se puede reintentar);
 *                                      transferencia / en tienda: PENDIENTE hasta que el ADMIN lo confirme.
 *   3. Al aprobarse el pago, pagos marca la venta como PAGADA y el ADMIN la avanza hasta ENTREGADA.
 *
 * SEGURIDAD: el cobro es SIMULADO. Al backend solo viajan los últimos 4 dígitos y la marca de la
 * tarjeta; nunca el número completo ni el CVV. Con una pasarela real (Webpay Plus, Mercado Pago)
 * esos datos los captura la pasarela en su propio formulario.
 */
import type {
  CartItem, CodigoMetodoPago, EstadoPedido, HistorialPedido, OpcionesEntrega, Pago, Pedido, ResumenPedidos, TipoEntrega,
} from '../types/cart';
import { ENTREGA_POR_DEFECTO } from '../data/pagos';
import { comunaValida, costoDespacho, desglosarIva, siguientesEstados } from '../utils/pedido';
import { soloDigitos } from '../utils/pago';
import { API, modoDemo, usarDatosEnMemoria } from './config';
import { ApiError, apiFetch } from './http';
import { repositorioMemoria } from './productRepository';
import { leerSesion } from './sesion';

export interface DatosPedido {
  nombre: string;
  telefono: string;
  entrega: { tipo: TipoEntrega; direccion?: string; comuna?: string };
  notas?: string;
}

export interface DatosPagoTarjeta {
  /** Número tal como lo escribió el cliente: aquí se reduce a los últimos 4 dígitos. */
  numero: string;
  marca?: string | null;
  cuotas?: number;
}

export interface SolicitudPago {
  metodo: CodigoMetodoPago;
  monto?: number;
  referencia?: string;
  tarjeta?: DatosPagoTarjeta;
}

export interface PedidoRepository {
  opcionesEntrega(): Promise<OpcionesEntrega>;
  crear(items: CartItem[], datos: DatosPedido): Promise<Pedido>;
  pagar(idVenta: number, pago: SolicitudPago): Promise<Pago>;
  obtener(id: number): Promise<Pedido | undefined>;
  pagosDe(idVenta: number): Promise<Pago[]>;
  /** CLIENTE: sus pedidos. ADMIN: todos (opcionalmente filtrados por estado). */
  listar(estado?: EstadoPedido): Promise<Pedido[]>;
  anular(id: number, motivo?: string): Promise<Pedido>;
  // ---- ADMIN
  resumen(): Promise<ResumenPedidos>;
  cambiarEstado(id: number, estado: EstadoPedido, motivo?: string): Promise<Pedido>;
  listarPagos(): Promise<Pago[]>;
  confirmarPago(idPago: number, estado: 'APROBADO' | 'RECHAZADO', motivo?: string): Promise<Pago>;
}

/** Arma el cuerpo de POST /pagos: de la tarjeta solo salen los últimos 4 dígitos. */
export function cuerpoPago(idVenta: number, p: SolicitudPago) {
  const tarjeta = p.tarjeta
    ? {
        ultimos4: soloDigitos(p.tarjeta.numero).slice(-4),
        marca: p.tarjeta.marca ?? undefined,
        cuotas: p.metodo === 'TARJETA_CREDITO' ? p.tarjeta.cuotas ?? 1 : 1,
      }
    : undefined;
  return { idVenta, metodo: p.metodo, monto: p.monto, referencia: p.referencia?.trim() || undefined, tarjeta };
}

// ----------------------------------------------------------------------------- API REST

const oNoEncontrado = async <T,>(promesa: Promise<T>): Promise<T | undefined> => {
  try {
    return await promesa;
  } catch (e) {
    if (e instanceof ApiError && e.estado === 404) return undefined;
    throw e;
  }
};

export const pedidosApi: PedidoRepository = {
  opcionesEntrega: () => apiFetch<OpcionesEntrega>(`${API.ventas}/ventas/opciones-entrega`),

  crear(items, datos) {
    return apiFetch<Pedido>(`${API.ventas}/ventas`, {
      method: 'POST',
      auth: true,
      body: {
        // Nunca se envían precios: los pone inventario
        items: items.map((i) => ({ codigo: i.product.codigo, cantidad: i.cantidad })),
        cliente: { nombre: datos.nombre.trim(), telefono: datos.telefono.trim() },
        entrega: {
          tipo: datos.entrega.tipo,
          direccion: datos.entrega.tipo === 'DESPACHO' ? datos.entrega.direccion?.trim() : undefined,
          comuna: datos.entrega.tipo === 'DESPACHO' ? datos.entrega.comuna : undefined,
        },
        notas: datos.notas?.trim() || undefined,
      },
    });
  },

  pagar: (idVenta, pago) =>
    apiFetch<Pago>(`${API.pagos}/pagos`, { method: 'POST', auth: true, body: cuerpoPago(idVenta, pago) }),

  obtener: (id) => oNoEncontrado(apiFetch<Pedido>(`${API.ventas}/ventas/${id}`, { auth: true })),

  pagosDe: (idVenta) => apiFetch<Pago[]>(`${API.pagos}/pagos?idVenta=${idVenta}`, { auth: true }),

  listar: (estado) =>
    apiFetch<Pedido[]>(`${API.ventas}/ventas${estado ? `?estado=${estado}` : ''}`, { auth: true }),

  anular: (id, motivo) =>
    apiFetch<Pedido>(`${API.ventas}/ventas/${id}/anular`, { method: 'POST', auth: true, body: { motivo: motivo?.trim() || undefined } }),

  resumen: () => apiFetch<ResumenPedidos>(`${API.ventas}/ventas/resumen`, { auth: true }),

  cambiarEstado: (id, estado, motivo) =>
    apiFetch<Pedido>(`${API.ventas}/ventas/${id}/estado`, {
      method: 'PUT', auth: true, body: { estado, motivo: motivo?.trim() || undefined },
    }),

  listarPagos: () => apiFetch<Pago[]>(`${API.pagos}/pagos`, { auth: true }),

  confirmarPago: (idPago, estado, motivo) =>
    apiFetch<Pago>(`${API.pagos}/pagos/${idPago}/estado`, {
      method: 'PUT', auth: true, body: { estado, motivo: motivo?.trim() || undefined },
    }),
};

// ----------------------------------------------------------------------------- En memoria

const CLAVE_DEMO = 'lm_pedidos_demo';
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface EstadoMemoria {
  pedidos: Pedido[];
  pagos: Pago[];
}

let memoria: EstadoMemoria = { pedidos: [], pagos: [] };

/** En modo demo los pedidos sobreviven a recargas (localStorage); en pruebas no. */
function cargarDemo() {
  if (!modoDemo) return;
  try {
    const data = JSON.parse(localStorage.getItem(CLAVE_DEMO) ?? 'null') as EstadoMemoria | null;
    if (data && Array.isArray(data.pedidos) && Array.isArray(data.pagos)) memoria = data;
  } catch { /* datos corruptos: se parte de cero */ }
}
function guardarDemo() {
  if (!modoDemo) return;
  try {
    localStorage.setItem(CLAVE_DEMO, JSON.stringify(memoria));
  } catch { /* sin almacenamiento */ }
}
cargarDemo();

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function usuarioActual() {
  const s = leerSesion();
  if (!s) throw new ApiError(401, 'Debes iniciar sesión.');
  return s.usuario;
}
const esAdmin = () => usuarioActual().rol === 'ADMIN';

function buscar(id: number): Pedido {
  const u = usuarioActual();
  const p = memoria.pedidos.find((x) => x.id === id);
  if (!p || (u.rol !== 'ADMIN' && p.correoCliente.toLowerCase() !== u.correo.toLowerCase())) {
    throw new ApiError(404, 'Venta no encontrada');
  }
  return p;
}

function registrar(p: Pedido, estado: EstadoPedido, motivo: string | undefined, autor: string) {
  const h: HistorialPedido = { estado, motivo, autor, fecha: new Date().toISOString() };
  p.historial = [...(p.historial ?? []), h];
  p.estado = estado;
  p.fechaActualizacion = h.fecha;
}

function marcarPagada(p: Pedido, metodo: CodigoMetodoPago) {
  registrar(p, 'PAGADA', `Pago aprobado (${metodo})`, 'servicio:pagos');
}

const codigoAutorizacion = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');

export const pedidosMemoria: PedidoRepository & { reset(): void } = {
  async opcionesEntrega() {
    return copia(ENTREGA_POR_DEFECTO);
  },

  async crear(items, datos) {
    const u = usuarioActual();
    if (items.length === 0) throw new ApiError(400, 'La venta debe tener al menos un producto');
    const o = ENTREGA_POR_DEFECTO;
    let comuna: string | undefined;
    if (datos.entrega.tipo === 'DESPACHO') {
      if ((datos.entrega.direccion ?? '').trim().length < 5) throw new ApiError(400, 'Ingresa la dirección de despacho (calle y número)');
      comuna = comunaValida(datos.entrega.comuna ?? '', o);
      if (!comuna) throw new ApiError(400, `Por ahora despachamos solo a: ${o.comunasDespacho.join(', ')}`);
    }
    let lineas;
    try {
      lineas = repositorioMemoria.descontarStock(items.map((i) => ({ codigo: i.product.codigo, cantidad: i.cantidad })));
    } catch (e) {
      throw new ApiError(409, e instanceof Error ? e.message : 'Stock insuficiente');
    }
    if (modoDemo) await esperar(500);
    const subtotal = lineas.reduce((s, l) => s + l.precioUnitario * l.cantidad, 0);
    const despacho = costoDespacho(datos.entrega.tipo, subtotal, o);
    const total = subtotal + despacho;
    const id = memoria.pedidos.reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const pedido: Pedido = {
      id,
      folio: `B-${String(id).padStart(6, '0')}`,
      fecha: new Date().toISOString(),
      correoCliente: u.correo,
      nombreCliente: datos.nombre.trim() || u.nombre,
      telefonoCliente: datos.telefono.trim() || undefined,
      estado: 'PENDIENTE_PAGO',
      tipoEntrega: datos.entrega.tipo,
      direccionEntrega: datos.entrega.tipo === 'DESPACHO' ? datos.entrega.direccion?.trim() : undefined,
      comuna,
      notas: datos.notas?.trim() || undefined,
      items: lineas.map((l) => ({ ...l, subtotal: l.precioUnitario * l.cantidad })),
      subtotal,
      costoDespacho: despacho,
      total,
      ...desglosarIva(total),
      historial: [],
    };
    registrar(pedido, 'PENDIENTE_PAGO', 'Pedido creado', u.correo);
    memoria.pedidos = [pedido, ...memoria.pedidos];
    guardarDemo();
    return copia(pedido);
  },

  async pagar(idVenta, solicitud) {
    const p = buscar(idVenta);
    const cuerpo = cuerpoPago(idVenta, solicitud);
    if (solicitud.metodo === 'EFECTIVO' && !esAdmin()) throw new ApiError(403, 'El método Efectivo en caja solo lo registra la tienda');
    if (p.estado !== 'PENDIENTE_PAGO') throw new ApiError(409, `El pedido ${p.folio} no está pendiente de pago (${p.estado})`);
    if (memoria.pagos.some((x) => x.idVenta === idVenta && (x.estado === 'APROBADO' || x.estado === 'PENDIENTE'))) {
      throw new ApiError(409, `El pedido ${p.folio} ya tiene un pago registrado en espera de confirmación`);
    }
    if (solicitud.metodo === 'EN_TIENDA' && p.tipoEntrega === 'DESPACHO') {
      throw new ApiError(400, 'El pago en tienda solo está disponible para pedidos con retiro en el local');
    }
    if (cuerpo.monto !== undefined && cuerpo.monto !== p.total) throw new ApiError(400, `El monto debe ser el total del pedido: ${p.total}`);
    const tarjeta = solicitud.metodo === 'TARJETA_CREDITO' || solicitud.metodo === 'TARJETA_DEBITO';
    if (tarjeta && !/^\d{4}$/.test(cuerpo.tarjeta?.ultimos4 ?? '')) throw new ApiError(400, 'Faltan los datos de la tarjeta (últimos 4 dígitos)');
    if (modoDemo) await esperar(1000); // simula la respuesta del banco

    const rechazado = tarjeta && cuerpo.tarjeta?.ultimos4 === '0002';
    const estado = tarjeta || solicitud.metodo === 'EFECTIVO' ? (rechazado ? 'RECHAZADO' : 'APROBADO') : 'PENDIENTE';
    const ahora = new Date().toISOString();
    const pago: Pago = {
      id: memoria.pagos.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      idVenta,
      folioVenta: p.folio,
      correoCliente: p.correoCliente,
      metodo: solicitud.metodo,
      monto: p.total,
      referencia: cuerpo.referencia,
      tarjetaUltimos4: cuerpo.tarjeta?.ultimos4,
      tarjetaMarca: cuerpo.tarjeta?.marca,
      cuotas: tarjeta ? cuerpo.tarjeta?.cuotas : undefined,
      codigoAutorizacion: estado === 'APROBADO' ? codigoAutorizacion() : undefined,
      motivo: rechazado ? 'El banco emisor rechazó la transacción. Revisa los datos o usa otro medio de pago.' : undefined,
      estado,
      fecha: ahora,
      fechaActualizacion: ahora,
    };
    memoria.pagos = [pago, ...memoria.pagos];
    if (estado === 'APROBADO') marcarPagada(p, solicitud.metodo);
    guardarDemo();
    return copia(pago);
  },

  async obtener(id) {
    try {
      return copia(buscar(id));
    } catch (e) {
      if (e instanceof ApiError && e.estado === 404) return undefined;
      throw e;
    }
  },

  async pagosDe(idVenta) {
    const u = usuarioActual();
    return copia(
      memoria.pagos.filter(
        (x) => x.idVenta === idVenta && (u.rol === 'ADMIN' || x.correoCliente.toLowerCase() === u.correo.toLowerCase()),
      ),
    );
  },

  async listar(estado) {
    const u = usuarioActual();
    return copia(
      memoria.pedidos
        .filter((p) => u.rol === 'ADMIN' || p.correoCliente.toLowerCase() === u.correo.toLowerCase())
        .filter((p) => !estado || p.estado === estado),
    );
  },

  async anular(id, motivo) {
    const u = usuarioActual();
    const p = buscar(id);
    if (p.estado === 'ANULADA') throw new ApiError(409, 'La venta ya está anulada');
    if (p.estado === 'ENTREGADA') throw new ApiError(409, 'No se puede anular una venta entregada');
    if (u.rol !== 'ADMIN' && p.estado !== 'PENDIENTE_PAGO') throw new ApiError(403, 'Solo puedes anular pedidos que aún no están pagados');
    const estabaPagada = p.estado !== 'PENDIENTE_PAGO';
    repositorioMemoria.reponerStock(p.items.map((i) => ({ codigo: i.codigo, cantidad: i.cantidad })));
    let detalle = motivo?.trim() || (u.rol === 'ADMIN' ? 'Anulado por la tienda' : 'Anulado por el cliente');
    if (estabaPagada) detalle += '. Corresponde devolver el pago al cliente.';
    registrar(p, 'ANULADA', detalle, u.correo);
    guardarDemo();
    return copia(p);
  },

  async resumen() {
    if (!esAdmin()) throw new ApiError(403, 'No tienes permisos para esta acción.');
    const porEstado: Partial<Record<EstadoPedido, number>> = {};
    memoria.pedidos.forEach((p) => { porEstado[p.estado] = (porEstado[p.estado] ?? 0) + 1; });
    const porAtender = memoria.pedidos.filter((p) => ['PAGADA', 'EN_PREPARACION', 'LISTA_PARA_RETIRO', 'EN_CAMINO'].includes(p.estado)).length;
    return { total: memoria.pedidos.length, porAtender, porEstado };
  },

  async cambiarEstado(id, estado, motivo) {
    if (!esAdmin()) throw new ApiError(403, 'No tienes permisos para esta acción.');
    if (estado === 'ANULADA') return this.anular(id, motivo);
    const p = buscar(id);
    if (p.estado === estado) throw new ApiError(409, `El pedido ya está ${p.estado}`);
    if (p.estado === 'PENDIENTE_PAGO') {
      throw new ApiError(409, 'El pedido aún no está pagado. Confirma el pago desde la sección de pagos o anúlalo.');
    }
    if (!siguientesEstados(p).includes(estado)) throw new ApiError(409, `El pedido solo puede avanzar (está ${p.estado})`);
    registrar(p, estado, motivo?.trim() || undefined, usuarioActual().correo);
    guardarDemo();
    return copia(p);
  },

  async listarPagos() {
    const u = usuarioActual();
    return copia(memoria.pagos.filter((x) => u.rol === 'ADMIN' || x.correoCliente.toLowerCase() === u.correo.toLowerCase()));
  },

  async confirmarPago(idPago, estado, motivo) {
    if (!esAdmin()) throw new ApiError(403, 'No tienes permisos para esta acción.');
    const pago = memoria.pagos.find((x) => x.id === idPago);
    if (!pago) throw new ApiError(404, 'Pago no encontrado');
    if (pago.estado !== 'PENDIENTE') throw new ApiError(409, `El pago ya fue ${pago.estado}`);
    if (estado === 'RECHAZADO' && !motivo?.trim()) throw new ApiError(400, 'Indica el motivo del rechazo (se le informa al cliente)');
    const p = buscar(pago.idVenta);
    if (estado === 'APROBADO' && p.estado !== 'PENDIENTE_PAGO') {
      throw new ApiError(409, `La venta ya está ${p.estado} y no puede cambiar`);
    }
    pago.estado = estado;
    pago.motivo = motivo?.trim() || undefined;
    pago.fechaActualizacion = new Date().toISOString();
    if (estado === 'APROBADO') {
      pago.codigoAutorizacion = codigoAutorizacion();
      marcarPagada(p, pago.metodo);
    }
    guardarDemo();
    return copia(pago);
  },

  reset() {
    memoria = { pedidos: [], pagos: [] };
  },
};

// ----------------------------------------------------------------------------- Fachada

const fuente = (): PedidoRepository => (usarDatosEnMemoria ? pedidosMemoria : pedidosApi);

/** Punto de acceso que usa toda la app. */
export const pedidoService: PedidoRepository & { reset(): void } = {
  opcionesEntrega: () => fuente().opcionesEntrega(),
  crear: (items, datos) => fuente().crear(items, datos),
  pagar: (idVenta, pago) => fuente().pagar(idVenta, pago),
  obtener: (id) => fuente().obtener(id),
  pagosDe: (idVenta) => fuente().pagosDe(idVenta),
  listar: (estado) => fuente().listar(estado),
  anular: (id, motivo) => fuente().anular(id, motivo),
  resumen: () => fuente().resumen(),
  cambiarEstado: (id, estado, motivo) => fuente().cambiarEstado(id, estado, motivo),
  listarPagos: () => fuente().listarPagos(),
  confirmarPago: (idPago, estado, motivo) => fuente().confirmarPago(idPago, estado, motivo),
  /** Borra los pedidos en memoria (pruebas). */
  reset: () => pedidosMemoria.reset(),
};

