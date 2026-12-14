import { ESTADOS_PEDIDO } from '../../data/pagos';
import type { Pedido } from '../../types/cart';
import { flujoPedido, formatearFecha } from '../../utils/pedido';

/** Línea de tiempo del pedido: pasos según retiro o despacho, con la fecha de cada uno. */
export function SeguimientoPedido({ pedido }: { pedido: Pick<Pedido, 'estado' | 'tipoEntrega' | 'historial'> }) {
  if (pedido.estado === 'ANULADA') {
    const h = pedido.historial?.find((x) => x.estado === 'ANULADA');
    return (
      <div className="alert alert-danger mb-0" role="status">
        <strong>Pedido anulado</strong>{h ? ` el ${formatearFecha(h.fecha)}` : ''}.{h?.motivo ? ` ${h.motivo}` : ''}
      </div>
    );
  }
  const pasos = flujoPedido(pedido.tipoEntrega);
  const actual = pasos.indexOf(pedido.estado);
  const fechaDe = (estado: string) => pedido.historial?.filter((h) => h.estado === estado).slice(-1)[0]?.fecha;

  return (
    <ol className="lm-steps" aria-label="Seguimiento del pedido">
      {pasos.map((p, i) => {
        const estado = i < actual ? 'hecho' : i === actual ? 'actual' : 'pendiente';
        const fecha = fechaDe(p);
        return (
          <li key={p} className={`lm-step ${estado}`} aria-current={estado === 'actual' ? 'step' : undefined}>
            <span className="lm-step-dot" aria-hidden="true">{i < actual ? '✓' : ESTADOS_PEDIDO[p].icono}</span>
            <span className="lm-step-label">{ESTADOS_PEDIDO[p].texto}</span>
            {fecha && i <= actual && <span className="lm-step-date">{formatearFecha(fecha)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
