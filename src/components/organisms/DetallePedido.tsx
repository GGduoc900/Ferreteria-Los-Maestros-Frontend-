import { Info } from '../../data/Info';
import { ESTADOS_PEDIDO, nombreMetodo } from '../../data/pagos';
import type { Pago, Pedido } from '../../types/cart';
import { formatCLP } from '../../utils/format';
import { formatearFecha, pagoVigente } from '../../utils/pedido';
import { EstadoPagoBadge } from '../molecules/EstadoPedidoBadge';

interface DetallePedidoProps {
  pedido: Pedido;
  pagos: Pago[];
  /** Muestra el historial completo de cambios (vista del ADMIN). */
  mostrarHistorial?: boolean;
}

/** Organismo: datos del cliente y la entrega, productos, totales y pago de un pedido. */
export function DetallePedido({ pedido, pagos, mostrarHistorial = false }: DetallePedidoProps) {
  const pago = pagoVigente(pagos);
  return (
    <>
      <div className="row g-3 mb-3">
        <div className="col-12 col-md-6">
          <h2 className="h6 text-uppercase text-muted mb-2">Cliente</h2>
          <p className="mb-0">{pedido.nombreCliente ?? pedido.correoCliente}</p>
          <p className="mb-0 small"><a href={`mailto:${pedido.correoCliente}`}>{pedido.correoCliente}</a></p>
          {pedido.telefonoCliente && <p className="mb-0 small"><a href={`tel:${pedido.telefonoCliente.replace(/\s/g, '')}`}>{pedido.telefonoCliente}</a></p>}
        </div>
        <div className="col-12 col-md-6">
          <h2 className="h6 text-uppercase text-muted mb-2">Entrega</h2>
          {pedido.tipoEntrega === 'DESPACHO' ? (
            <p className="mb-0">🚚 Despacho a {pedido.direccionEntrega}, {pedido.comuna}</p>
          ) : (
            <p className="mb-0">🏪 Retiro en tienda · {Info.direccion}</p>
          )}
          {pedido.notas && <p className="mb-0 small text-muted">Nota: {pedido.notas}</p>}
        </div>
      </div>

      <div className="table-responsive">
        <table className="table table-sm align-middle">
          <thead><tr><th>Producto</th><th className="text-end">Cant.</th><th className="text-end">Subtotal</th></tr></thead>
          <tbody>
            {pedido.items.map((l) => (
              <tr key={l.codigo}>
                <td>{l.nombre}<div className="small text-muted">{l.codigo} · {formatCLP(l.precioUnitario)} c/u</div></td>
                <td className="text-end">{l.cantidad}</td>
                <td className="text-end">{formatCLP(l.subtotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}>Subtotal productos</td><td className="text-end">{formatCLP(pedido.subtotal ?? pedido.total)}</td></tr>
            {pedido.tipoEntrega === 'DESPACHO' && (
              <tr><td colSpan={2}>Despacho</td><td className="text-end">{pedido.costoDespacho > 0 ? formatCLP(pedido.costoDespacho) : 'Gratis'}</td></tr>
            )}
            <tr className="small text-muted"><td colSpan={2}>Neto / IVA (19 %)</td><td className="text-end">{formatCLP(pedido.neto)} / {formatCLP(pedido.iva)}</td></tr>
            <tr><th colSpan={2}>Total</th><th className="text-end" data-testid="total-pedido">{formatCLP(pedido.total)}</th></tr>
          </tfoot>
        </table>
      </div>

      <h2 className="h6 text-uppercase text-muted mb-2">Pago</h2>
      {pago ? (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-1" data-testid="pago-vigente">
          <EstadoPagoBadge estado={pago.estado} />
          <span>
            {nombreMetodo(pago.metodo)}
            {pago.tarjetaUltimos4 && ` ${pago.tarjetaMarca ?? ''} terminada en ${pago.tarjetaUltimos4}`}
            {pago.cuotas && pago.cuotas > 1 ? ` · ${pago.cuotas} cuotas` : ''}
            {pago.codigoAutorizacion && <span className="text-muted small"> · Autorización {pago.codigoAutorizacion}</span>}
          </span>
        </div>
      ) : (
        <p className="text-muted small">Aún no hay pagos registrados.</p>
      )}
      {pago?.motivo && <p className="small text-muted mb-1">{pago.motivo}</p>}
      {pagos.length > 1 && (
        <details className="small text-muted mb-2">
          <summary>{pagos.length} intentos de pago</summary>
          <ul className="mb-0">
            {pagos.map((p) => (
              <li key={p.id}>{formatearFecha(p.fecha)} · {nombreMetodo(p.metodo)} · {p.estado}{p.motivo ? ` (${p.motivo})` : ''}</li>
            ))}
          </ul>
        </details>
      )}

      {mostrarHistorial && pedido.historial && pedido.historial.length > 0 && (
        <>
          <h2 className="h6 text-uppercase text-muted mt-3 mb-2">Historial</h2>
          <ul className="list-unstyled small mb-0" data-testid="historial">
            {pedido.historial.map((h, i) => (
              <li key={i} className="mb-1">
                <strong>{ESTADOS_PEDIDO[h.estado]?.texto ?? h.estado}</strong> · {formatearFecha(h.fecha)}
                {h.autor && <span className="text-muted"> · {h.autor}</span>}
                {h.motivo && <div className="text-muted">{h.motivo}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
