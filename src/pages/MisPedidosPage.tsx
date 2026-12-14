import { Link } from 'react-router-dom';
import { Alert } from '../components/atoms/Alert';
import { Cargando } from '../components/atoms/Cargando';
import { EstadoPedidoBadge } from '../components/molecules/EstadoPedidoBadge';
import { usePedidos } from '../hooks/usePedidos';
import { formatCLP } from '../utils/format';
import { formatearFecha } from '../utils/pedido';

/** Historial de compras del cliente (ruta protegida: cualquier sesión). */
export function MisPedidosPage() {
  const { pedidos, loading, error } = usePedidos();

  return (
    <>
      <h1 className="h3 mb-3">Mis pedidos</h1>
      {loading && <Cargando texto="Cargando tus pedidos…" />}
      {error && <Alert variant="danger">No pudimos cargar tus pedidos: {error}</Alert>}
      {!loading && !error && pedidos.length === 0 && (
        <div className="lm-panel p-5 text-center">
          <div style={{ fontSize: '3rem' }} aria-hidden="true">📦</div>
          <p className="mb-3">Aún no tienes pedidos.</p>
          <Link to="/" className="btn btn-primary">Ir al catálogo</Link>
        </div>
      )}
      {!loading && pedidos.length > 0 && (
        <div className="lm-table-wrap table-responsive">
          <table className="table table-hover align-middle">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Fecha</th>
                <th className="d-none d-md-table-cell">Entrega</th>
                <th className="text-end">Total</th>
                <th>Estado</th>
                <th><span className="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((p) => (
                <tr key={p.id}>
                  <td className="fw-semibold">{p.folio}<div className="small text-muted">{p.items.reduce((s, i) => s + i.cantidad, 0)} productos</div></td>
                  <td className="small">{formatearFecha(p.fecha)}</td>
                  <td className="d-none d-md-table-cell small">{p.tipoEntrega === 'DESPACHO' ? `Despacho · ${p.comuna}` : 'Retiro en tienda'}</td>
                  <td className="text-end">{formatCLP(p.total)}</td>
                  <td><EstadoPedidoBadge estado={p.estado} /></td>
                  <td className="text-end">
                    <Link to={`/pedido/${p.id}`} className="btn btn-outline-primary btn-sm" aria-label={`Ver pedido ${p.folio}`}>
                      {p.estado === 'PENDIENTE_PAGO' ? 'Ver / pagar' : 'Ver'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
