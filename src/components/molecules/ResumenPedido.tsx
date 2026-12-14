import type { CartItem, TipoEntrega } from '../../types/cart';
import { subtotalItem } from '../../utils/cart';
import { formatCLP } from '../../utils/format';
import { desglosarIva } from '../../utils/pedido';

interface ResumenPedidoProps {
  items: CartItem[];
  /** Suma de los productos. */
  total: number;
  /** Tipo de entrega elegido (si no se indica, no se muestra la línea de despacho). */
  tipoEntrega?: TipoEntrega;
  /** Costo de despacho ya calculado. */
  despacho?: number;
}

/** Lista compacta de productos con subtotal, despacho, total e IVA (se usa en el pago). */
export function ResumenPedido({ items, total, tipoEntrega, despacho = 0 }: ResumenPedidoProps) {
  const totalFinal = total + (tipoEntrega === 'DESPACHO' ? despacho : 0);
  const { neto, iva } = desglosarIva(totalFinal);
  return (
    <>
      <ul className="list-unstyled mb-3">
        {items.map((i) => (
          <li key={i.product.codigo} className="d-flex justify-content-between gap-3 py-1 small">
            <span>{i.cantidad} × {i.product.nombre}</span>
            <span className="text-nowrap">{formatCLP(subtotalItem(i))}</span>
          </li>
        ))}
      </ul>
      {tipoEntrega && (
        <dl className="small mb-2 lm-totales">
          <div><dt>Subtotal productos</dt><dd>{formatCLP(total)}</dd></div>
          <div>
            <dt>{tipoEntrega === 'DESPACHO' ? 'Despacho a domicilio' : 'Retiro en tienda'}</dt>
            <dd data-testid="costo-despacho">{tipoEntrega === 'DESPACHO' && despacho > 0 ? formatCLP(despacho) : 'Gratis'}</dd>
          </div>
        </dl>
      )}
      <div className="d-flex justify-content-between align-items-center border-top pt-3">
        <strong>Total a pagar</strong>
        <span className="lm-price" data-testid="total-pagar">{formatCLP(totalFinal)}</span>
      </div>
      <p className="small text-muted text-end mb-0 mt-1">Neto {formatCLP(neto)} + IVA {formatCLP(iva)}</p>
    </>
  );
}
