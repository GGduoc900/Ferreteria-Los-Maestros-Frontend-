import type { EstadoPedido, OpcionesEntrega, Pago, Pedido, TipoEntrega } from '../types/cart';

/** Mismo cálculo que el microservicio de ventas: total con IVA incluido (19 %). */
export function desglosarIva(total: number): { neto: number; iva: number } {
  const neto = Math.round(total / 1.19);
  return { neto, iva: total - neto };
}

/** Costo de despacho (las mismas reglas que ReglasEntrega en ventas). */
export function costoDespacho(tipo: TipoEntrega, subtotal: number, o: OpcionesEntrega): number {
  if (tipo !== 'DESPACHO') return 0;
  return subtotal >= o.despachoGratisDesde ? 0 : o.costoDespacho;
}

/** Cuánto falta para el despacho gratis (0 si ya se alcanzó). */
export const faltaParaDespachoGratis = (subtotal: number, o: OpcionesEntrega): number =>
  Math.max(0, o.despachoGratisDesde - subtotal);

const normalizar = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Devuelve la comuna con su nombre oficial si se despacha allí. */
export const comunaValida = (comuna: string, o: OpcionesEntrega): string | undefined =>
  o.comunasDespacho.find((c) => normalizar(c) === normalizar(comuna));

/** Pasos del seguimiento según el tipo de entrega (sin ANULADA). */
export function flujoPedido(tipo: TipoEntrega): EstadoPedido[] {
  return tipo === 'DESPACHO'
    ? ['PENDIENTE_PAGO', 'PAGADA', 'EN_PREPARACION', 'EN_CAMINO', 'ENTREGADA']
    : ['PENDIENTE_PAGO', 'PAGADA', 'EN_PREPARACION', 'LISTA_PARA_RETIRO', 'ENTREGADA'];
}

/**
 * Estados a los que el ADMIN puede llevar el pedido (las mismas reglas que VentaService):
 * solo hacia adelante y nunca a PAGADA a mano (eso ocurre al confirmar un pago).
 */
export function siguientesEstados(p: Pick<Pedido, 'estado' | 'tipoEntrega'>): EstadoPedido[] {
  if (p.estado === 'ANULADA' || p.estado === 'ENTREGADA') return [];
  if (p.estado === 'PENDIENTE_PAGO') return ['ANULADA'];
  const flujo = flujoPedido(p.tipoEntrega);
  return [...flujo.slice(flujo.indexOf(p.estado) + 1), 'ANULADA'];
}

/** Puede volver a pagar: está pendiente y no tiene un pago aprobado o por confirmar. */
export const puedePagar = (p: Pick<Pedido, 'estado'>, pagos: Pago[]): boolean =>
  p.estado === 'PENDIENTE_PAGO' && !pagos.some((x) => x.estado === 'APROBADO' || x.estado === 'PENDIENTE');

/** El pago que importa mostrar: el aprobado, o si no, el pendiente, o si no, el último intento. */
export function pagoVigente(pagos: Pago[]): Pago | undefined {
  return (
    pagos.find((x) => x.estado === 'APROBADO') ??
    pagos.find((x) => x.estado === 'PENDIENTE') ??
    [...pagos].sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  );
}

export const formatearFecha = (iso: string): string =>
  new Date(iso).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
