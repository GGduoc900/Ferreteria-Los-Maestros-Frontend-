import { ESTADOS_PAGO, ESTADOS_PEDIDO } from '../../data/pagos';
import type { EstadoPago, EstadoPedido } from '../../types/cart';
import { Badge } from '../atoms/Badge';

export function EstadoPedidoBadge({ estado }: { estado: EstadoPedido }) {
  const e = ESTADOS_PEDIDO[estado];
  return <Badge variant={e?.variante ?? 'secondary'}>{e?.texto ?? estado}</Badge>;
}

export function EstadoPagoBadge({ estado }: { estado: EstadoPago }) {
  const e = ESTADOS_PAGO[estado];
  return <Badge variant={e?.variante ?? 'secondary'}>{e?.texto ?? estado}</Badge>;
}
