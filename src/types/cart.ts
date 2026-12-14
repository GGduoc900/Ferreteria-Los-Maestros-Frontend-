import type { Product } from './product';

export interface CartItem {
  product: Product;
  cantidad: number;
}

/** Métodos que el cliente elige en el sitio (ids de la interfaz). */
export type MetodoPago = 'credito' | 'debito' | 'transferencia' | 'tienda';

/** Códigos del microservicio de pagos. EFECTIVO solo lo registra el ADMIN en caja. */
export type CodigoMetodoPago = 'TARJETA_CREDITO' | 'TARJETA_DEBITO' | 'TRANSFERENCIA' | 'EN_TIENDA' | 'EFECTIVO';

/** Estados del pedido (microservicio de ventas). */
export type EstadoPedido =
  | 'PENDIENTE_PAGO'
  | 'PAGADA'
  | 'EN_PREPARACION'
  | 'LISTA_PARA_RETIRO'
  | 'EN_CAMINO'
  | 'ENTREGADA'
  | 'ANULADA';

export type EstadoPago = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export type TipoEntrega = 'RETIRO' | 'DESPACHO';

export interface LineaPedido {
  codigo: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface HistorialPedido {
  estado: EstadoPedido;
  motivo?: string;
  autor?: string;
  fecha: string; // ISO
}

/** Venta tal como la devuelve GET /ventas/{id}. */
export interface Pedido {
  id: number;
  folio: string;
  fecha: string; // ISO
  fechaActualizacion?: string;
  correoCliente: string;
  nombreCliente?: string;
  telefonoCliente?: string;
  estado: EstadoPedido;
  tipoEntrega: TipoEntrega;
  direccionEntrega?: string;
  comuna?: string;
  notas?: string;
  items: LineaPedido[];
  /** Suma de los productos (IVA incluido). */
  subtotal: number;
  costoDespacho: number;
  neto: number;
  iva: number;
  /** subtotal + despacho: lo que se cobra. */
  total: number;
  historial?: HistorialPedido[];
}

/** Pago tal como lo devuelve el microservicio de pagos. Nunca trae el número completo de la tarjeta. */
export interface Pago {
  id: number;
  idVenta: number;
  folioVenta?: string;
  correoCliente: string;
  metodo: CodigoMetodoPago;
  monto: number;
  referencia?: string;
  tarjetaUltimos4?: string;
  tarjetaMarca?: string;
  cuotas?: number;
  codigoAutorizacion?: string;
  motivo?: string;
  estado: EstadoPago;
  fecha: string;
  fechaActualizacion?: string;
}

export interface OpcionesEntrega {
  costoDespacho: number;
  despachoGratisDesde: number;
  comunasDespacho: string[];
}

export interface ResumenPedidos {
  total: number;
  porAtender: number;
  porEstado: Partial<Record<EstadoPedido, number>>;
}
