import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/atoms/Alert';
import { Cargando } from '../../components/atoms/Cargando';
import { AdminTabs } from '../../components/molecules/AdminTabs';
import { EstadoPagoBadge, EstadoPedidoBadge } from '../../components/molecules/EstadoPedidoBadge';
import { ESTADOS_PEDIDO, nombreMetodo } from '../../data/pagos';
import { usePedidos } from '../../hooks/usePedidos';
import type { EstadoPedido } from '../../types/cart';
import { formatCLP } from '../../utils/format';
import { formatearFecha, pagoVigente } from '../../utils/pedido';

type Filtro = '' | 'POR_ATENDER' | 'PAGO_POR_CONFIRMAR' | EstadoPedido;

const POR_ATENDER: EstadoPedido[] = ['PAGADA', 'EN_PREPARACION', 'LISTA_PARA_RETIRO', 'EN_CAMINO'];
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Ruta protegida: solo ADMIN. Pedidos de todos los clientes (ventas) con su pago (pagos). */
export function AdminPedidosPage() {
  const { pedidos, pagos, loading, error } = usePedidos(undefined, true);
  const [filtro, setFiltro] = useState<Filtro>('');
  const [texto, setTexto] = useState('');

  const pagosPorVenta = useMemo(() => {
    const m = new Map<number, typeof pagos>();
    pagos.forEach((p) => m.set(p.idVenta, [...(m.get(p.idVenta) ?? []), p]));
    return m;
  }, [pagos]);

  const porConfirmar = pagos.filter((p) => p.estado === 'PENDIENTE').length;
  const porAtender = pedidos.filter((p) => POR_ATENDER.includes(p.estado)).length;

  const visibles = pedidos.filter((p) => {
    const pagosDe = pagosPorVenta.get(p.id) ?? [];
    if (filtro === 'POR_ATENDER' && !POR_ATENDER.includes(p.estado)) return false;
    if (filtro === 'PAGO_POR_CONFIRMAR' && !pagosDe.some((x) => x.estado === 'PENDIENTE')) return false;
    if (filtro && filtro !== 'POR_ATENDER' && filtro !== 'PAGO_POR_CONFIRMAR' && p.estado !== filtro) return false;
    const q = normalizar(texto.trim());
    return !q || normalizar(`${p.folio} ${p.nombreCliente ?? ''} ${p.correoCliente}`).includes(q);
  });

  return (
    <>
      <AdminTabs />
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <span className="lm-eyebrow mb-1" style={{ background: '#fdeee0', color: '#c1600f' }}>Panel</span>
          <h1 className="h3 mb-0">Pedidos</h1>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <ResumenCard titulo="Pagos por confirmar" valor={porConfirmar} onClick={() => setFiltro('PAGO_POR_CONFIRMAR')} destacado={porConfirmar > 0} />
        <ResumenCard titulo="Por atender" valor={porAtender} onClick={() => setFiltro('POR_ATENDER')} destacado={porAtender > 0} />
        <ResumenCard titulo="Pedidos totales" valor={pedidos.length} onClick={() => setFiltro('')} />
      </div>

      <div className="lm-panel mb-3">
        <div className="row g-2 align-items-end">
          <div className="col-12 col-md-5">
            <label htmlFor="buscar-pedido" className="form-label fw-semibold mb-1">Buscar</label>
            <input id="buscar-pedido" type="search" className="form-control" placeholder="Folio, nombre o correo" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div className="col-12 col-md-4">
            <label htmlFor="filtro-pedido" className="form-label fw-semibold mb-1">Estado</label>
            <select id="filtro-pedido" className="form-select" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
              <option value="">Todos</option>
              <option value="PAGO_POR_CONFIRMAR">Pago por confirmar</option>
              <option value="POR_ATENDER">Por atender (pagados en curso)</option>
              {(Object.keys(ESTADOS_PEDIDO) as EstadoPedido[]).map((e) => (
                <option key={e} value={e}>{ESTADOS_PEDIDO[e].texto}</option>
              ))}
            </select>
          </div>
          <div className="col-12 col-md-3">
            <button type="button" className="btn btn-outline-secondary w-100" onClick={() => { setFiltro(''); setTexto(''); }}>Limpiar filtros</button>
          </div>
        </div>
      </div>

      {loading && <Cargando texto="Cargando pedidos…" />}
      {error && <Alert variant="danger">No pudimos cargar los pedidos: {error}</Alert>}
      {!loading && !error && visibles.length === 0 && <Alert variant="info">No hay pedidos con estos filtros.</Alert>}
      {!loading && !error && visibles.length > 0 && (
        <div className="lm-table-wrap table-responsive">
          <table className="table table-hover align-middle">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th className="d-none d-md-table-cell">Entrega</th>
                <th className="text-end">Total</th>
                <th className="d-none d-lg-table-cell">Pago</th>
                <th>Estado</th>
                <th><span className="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((p) => {
                const pago = pagoVigente(pagosPorVenta.get(p.id) ?? []);
                return (
                  <tr key={p.id} data-testid={`pedido-${p.folio}`}>
                    <td className="fw-semibold">{p.folio}<div className="small text-muted fw-normal">{formatearFecha(p.fecha)}</div></td>
                    <td>{p.nombreCliente ?? '—'}<div className="small text-muted">{p.correoCliente}</div></td>
                    <td className="d-none d-md-table-cell small">{p.tipoEntrega === 'DESPACHO' ? `🚚 ${p.comuna}` : '🏪 Retiro'}</td>
                    <td className="text-end">{formatCLP(p.total)}</td>
                    <td className="d-none d-lg-table-cell small">
                      {pago ? <><EstadoPagoBadge estado={pago.estado} /><div className="text-muted">{nombreMetodo(pago.metodo)}</div></> : <span className="text-muted">Sin pago</span>}
                    </td>
                    <td><EstadoPedidoBadge estado={p.estado} /></td>
                    <td className="text-end">
                      <Link to={`/admin/pedidos/${p.id}`} className="btn btn-outline-primary btn-sm" aria-label={`Gestionar pedido ${p.folio}`}>Gestionar</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ResumenCard({ titulo, valor, onClick, destacado = false }: { titulo: string; valor: number; onClick: () => void; destacado?: boolean }) {
  return (
    <div className="col-12 col-sm-4">
      <button type="button" className={`lm-panel w-100 text-start lm-stat${destacado ? ' destacado' : ''}`} onClick={onClick}>
        <span className="d-block small text-muted">{titulo}</span>
        <strong className="fs-3">{valor}</strong>
      </button>
    </div>
  );
}
