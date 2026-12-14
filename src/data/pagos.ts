import type { CodigoMetodoPago, EstadoPago, EstadoPedido, MetodoPago, OpcionesEntrega } from '../types/cart';

export interface InfoMetodoPago {
  id: MetodoPago;
  /** Código que entiende el microservicio de pagos. */
  codigo: CodigoMetodoPago;
  nombre: string;
  descripcion: string;
  icono: string;
  /** true = se aprueba al instante; false = queda pendiente hasta que la tienda lo confirme. */
  inmediato: boolean;
}

export const METODOS_PAGO: InfoMetodoPago[] = [
  { id: 'credito', codigo: 'TARJETA_CREDITO', nombre: 'Tarjeta de crédito', descripcion: 'Visa, Mastercard o American Express. Hasta 12 cuotas.', icono: '💳', inmediato: true },
  { id: 'debito', codigo: 'TARJETA_DEBITO', nombre: 'Tarjeta de débito', descripcion: 'Redcompra y débito Visa/Mastercard.', icono: '🏦', inmediato: true },
  { id: 'transferencia', codigo: 'TRANSFERENCIA', nombre: 'Transferencia bancaria', descripcion: 'Transfiere y envía el comprobante. Preparamos el pedido al confirmar el pago.', icono: '🔁', inmediato: false },
  { id: 'tienda', codigo: 'EN_TIENDA', nombre: 'Pago en tienda', descripcion: 'Reserva tu pedido y paga en el local (efectivo o tarjeta) al retirarlo.', icono: '🏪', inmediato: false },
];

/** Nombre legible de un código de pagos (incluye EFECTIVO, que registra la tienda). */
export const nombreMetodo = (codigo: CodigoMetodoPago): string =>
  METODOS_PAGO.find((m) => m.codigo === codigo)?.nombre ?? (codigo === 'EFECTIVO' ? 'Efectivo en caja' : codigo);

export const CUOTAS_DISPONIBLES = ['1', '2', '3', '6', '12'];

/** EJEMPLO: deben coincidir con pagos.transferencia.* del microservicio de pagos. */
export const datosTransferencia = {
  banco: 'Banco de Chile',
  tipoCuenta: 'Cuenta corriente',
  numeroCuenta: '000-00000-00',
  titular: 'Ferretería Los Maestros SpA',
  rut: '76.000.000-0',
  correoComprobante: 'pagos@losmaestros.cl',
};

/** Horas que se mantiene reservado un pedido pendiente de pago. */
export const HORAS_RESERVA = 48;

/**
 * Reglas de despacho por defecto (las reales las entrega GET /ventas/opciones-entrega).
 * Se usan en modo demo y mientras cargan.
 */
export const ENTREGA_POR_DEFECTO: OpcionesEntrega = {
  costoDespacho: 4990,
  despachoGratisDesde: 60000,
  comunasDespacho: ['La Serena', 'Coquimbo'],
};

/** Tarjeta de prueba que simula un rechazo del banco (termina en 0002, igual que en el backend). */
export const TARJETA_RECHAZADA_DE_PRUEBA = '4000 0000 0000 0002';

type VarianteBadge = 'success' | 'warning' | 'danger' | 'secondary' | 'primary';

export const ESTADOS_PEDIDO: Record<EstadoPedido, { texto: string; variante: VarianteBadge; icono: string }> = {
  PENDIENTE_PAGO: { texto: 'Pendiente de pago', variante: 'warning', icono: '🕒' },
  PAGADA: { texto: 'Pagado', variante: 'success', icono: '✅' },
  EN_PREPARACION: { texto: 'En preparación', variante: 'primary', icono: '📦' },
  LISTA_PARA_RETIRO: { texto: 'Listo para retiro', variante: 'primary', icono: '🏪' },
  EN_CAMINO: { texto: 'En camino', variante: 'primary', icono: '🚚' },
  ENTREGADA: { texto: 'Entregado', variante: 'success', icono: '🎉' },
  ANULADA: { texto: 'Anulado', variante: 'danger', icono: '✖' },
};

export const ESTADOS_PAGO: Record<EstadoPago, { texto: string; variante: VarianteBadge }> = {
  PENDIENTE: { texto: 'Pago por confirmar', variante: 'warning' },
  APROBADO: { texto: 'Pago aprobado', variante: 'success' },
  RECHAZADO: { texto: 'Pago rechazado', variante: 'danger' },
};
