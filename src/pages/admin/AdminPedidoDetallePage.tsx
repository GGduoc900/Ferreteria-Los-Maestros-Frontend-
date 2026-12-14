import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/atoms/Alert';
import { Cargando } from '../../components/atoms/Cargando';
import { AdminTabs } from '../../components/molecules/AdminTabs';
import { EstadoPedidoBadge } from '../../components/molecules/EstadoPedidoBadge';
import { SeguimientoPedido } from '../../components/molecules/SeguimientoPedido';
import { DetallePedido } from '../../components/organisms/DetallePedido';
import { useAvisosAdmin } from '../../context/AvisosAdminContext';
import { ESTADOS_PEDIDO, nombreMetodo } from '../../data/pagos';
import { usePedido } from '../../hooks/usePedidos';
import { pedidoService } from '../../services/pedidoService';
import type { EstadoPedido } from '../../types/cart';
import { formatCLP } from '../../utils/format';
import { formatearFecha, siguientesEstados } from '../../utils/pedido';

/** Texto de los botones para avanzar el pedido. */
const ACCION: Partial<Record<EstadoPedido, string>> = {
  EN_PREPARACION: 'Marcar en preparación',
  LISTA_PARA_RETIRO: 'Listo para retiro',
  EN_CAMINO: 'Marcar en camino',
  ENTREGADA: 'Marcar entregado',
};

/** Ruta protegida: solo ADMIN. Confirmar pagos, avanzar el pedido y anular. Cada cambio se avisa al cliente por correo. */
export function AdminPedidoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const { pedido, pagos, loading, error, recargar } = usePedido(Number(id));
  const { refrescar } = useAvisosAdmin();

  const [nota, setNota] = useState('');
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);

  if (loading) return <><AdminTabs /><Cargando texto="Cargando pedido…" /></>;
  if (error || !pedido) {
    return (
      <>
        <AdminTabs />
        <Alert variant="danger">{error ?? 'Pedido no encontrado.'}</Alert>
        <Link to="/admin/pedidos" className="btn btn-outline-primary">Volver a pedidos</Link>
      </>
    );
  }

  const pagoPendiente = pagos.find((p) => p.estado === 'PENDIENTE');
  const sinPagoEnCurso = pedido.estado === 'PENDIENTE_PAGO' && !pagos.some((p) => p.estado === 'PENDIENTE' || p.estado === 'APROBADO');
  const avances = siguientesEstados(pedido).filter((e) => e !== 'ANULADA');
  const puedeAnular = siguientesEstados(pedido).includes('ANULADA');

  const ejecutar = async (accion: () => Promise<unknown>, exito: string) => {
    setProcesando(true);
    setAviso(null);
    try {
      await accion();
      setAviso({ tipo: 'success', texto: exito });
      setNota('');
      setMotivoRechazo('');
      setRechazando(false);
      setAnulando(false);
      await recargar();
      refrescar();
    } catch (e) {
      setAviso({ tipo: 'danger', texto: e instanceof Error ? e.message : 'No se pudo completar la acción.' });
    } finally {
      setProcesando(false);
    }
  };

  return (
    <>
      <AdminTabs />
      <Link to="/admin/pedidos" className="btn btn-link px-0 mb-2">← Pedidos</Link>
      <div className="row g-4">
        <div className="col-12 col-lg-8">
          <div className="lm-panel p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h1 className="h3 mb-1">Pedido {pedido.folio}</h1>
                <p className="small text-muted mb-0">Creado el {formatearFecha(pedido.fecha)}</p>
              </div>
              <EstadoPedidoBadge estado={pedido.estado} />
            </div>
            <div className="mb-4"><SeguimientoPedido pedido={pedido} /></div>
            <DetallePedido pedido={pedido} pagos={pagos} mostrarHistorial />
          </div>
        </div>

        <div className="col-12 col-lg-4">
          <aside className="lm-panel p-4 lm-sticky" aria-label="Acciones del pedido">
            <h2 className="h5">Acciones</h2>
            {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}

            {/* 1) Pago por confirmar (transferencia / en tienda) */}
            {pagoPendiente && (
              <div className="border rounded-3 p-3 mb-3" data-testid="pago-por-confirmar">
                <strong className="d-block">Pago por confirmar</strong>
                <p className="small mb-2">
                  {nombreMetodo(pagoPendiente.metodo)} por {formatCLP(pagoPendiente.monto)}
                  {pagoPendiente.referencia ? ` · Ref. ${pagoPendiente.referencia}` : ''}.
                  {pagoPendiente.metodo === 'TRANSFERENCIA' ? ' Confirma cuando veas la transferencia en la cuenta.' : ' Confirma cuando el cliente pague en caja.'}
                </p>
                {!rechazando ? (
                  <div className="d-flex flex-wrap gap-2">
                    <button
                      type="button" className="btn btn-success btn-sm" disabled={procesando}
                      onClick={() => ejecutar(() => pedidoService.confirmarPago(pagoPendiente.id, 'APROBADO'), 'Pago confirmado. El pedido quedó pagado y se avisó al cliente.')}
                    >
                      Confirmar pago recibido
                    </button>
                    <button type="button" className="btn btn-outline-danger btn-sm" disabled={procesando} onClick={() => setRechazando(true)}>
                      Rechazar pago
                    </button>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="motivo-rechazo" className="form-label small fw-semibold">Motivo (se le envía al cliente)</label>
                    <textarea id="motivo-rechazo" className="form-control form-control-sm mb-2" rows={2} maxLength={300} value={motivoRechazo} onChange={(e) => setMotivoRechazo(e.target.value)} />
                    <div className="d-flex gap-2">
                      <button
                        type="button" className="btn btn-danger btn-sm" disabled={procesando || !motivoRechazo.trim()}
                        onClick={() => ejecutar(() => pedidoService.confirmarPago(pagoPendiente.id, 'RECHAZADO', motivoRechazo), 'Pago rechazado. Se informó al cliente.')}
                      >
                        Confirmar rechazo
                      </button>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setRechazando(false)}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2) Venta en caja de un pedido sin pago en curso */}
            {sinPagoEnCurso && (
              <div className="border rounded-3 p-3 mb-3">
                <strong className="d-block">Sin pago registrado</strong>
                <p className="small mb-2">Si el cliente pagó en el local, registra el pago en efectivo.</p>
                <button
                  type="button" className="btn btn-outline-success btn-sm" disabled={procesando}
                  onClick={() => ejecutar(() => pedidoService.pagar(pedido.id, { metodo: 'EFECTIVO', monto: pedido.total }), 'Pago en efectivo registrado.')}
                >
                  Registrar pago en efectivo
                </button>
              </div>
            )}

            {/* 3) Avanzar el pedido */}
            {avances.length > 0 && !anulando && (
              <div className="mb-3">
                <label htmlFor="nota-estado" className="form-label small fw-semibold">Nota para el cliente (opcional)</label>
                <textarea
                  id="nota-estado" className="form-control form-control-sm mb-2" rows={2} maxLength={300}
                  placeholder="Ej: N.º de seguimiento, horario de entrega…" value={nota} onChange={(e) => setNota(e.target.value)}
                />
                <div className="d-grid gap-2">
                  {avances.map((e) => (
                    <button
                      key={e} type="button" className={`btn btn-sm ${e === avances[0] ? 'btn-primary' : 'btn-outline-primary'}`} disabled={procesando}
                      onClick={() => ejecutar(() => pedidoService.cambiarEstado(pedido.id, e, nota), `Pedido actualizado a «${ESTADOS_PEDIDO[e].texto}». Se avisó al cliente por correo.`)}
                    >
                      {ACCION[e] ?? ESTADOS_PEDIDO[e].texto}
                    </button>
                  ))}
                </div>
                {avances.length > 1 && <small className="text-muted d-block mt-1">Puedes saltar pasos si corresponde.</small>}
              </div>
            )}

            {/* 4) Anular */}
            {puedeAnular && !anulando && (
              <button type="button" className="btn btn-outline-danger btn-sm w-100" disabled={procesando} onClick={() => setAnulando(true)}>
                Anular pedido
              </button>
            )}
            {puedeAnular && anulando && (
              <div className="border border-danger rounded-3 p-3" role="alertdialog" aria-label="Confirmar anulación">
                <p className="small mb-2">
                  Se devolverá el stock{pedido.estado !== 'PENDIENTE_PAGO' ? ' y deberás reembolsar el pago al cliente' : ''}.
                </p>
                <label htmlFor="motivo-anular" className="form-label small fw-semibold">Motivo (se le envía al cliente)</label>
                <textarea id="motivo-anular" className="form-control form-control-sm mb-2" rows={2} maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} />
                <div className="d-flex gap-2">
                  <button
                    type="button" className="btn btn-danger btn-sm" disabled={procesando}
                    onClick={() => ejecutar(() => pedidoService.cambiarEstado(pedido.id, 'ANULADA', nota), 'Pedido anulado y stock devuelto.')}
                  >
                    Confirmar anulación
                  </button>
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAnulando(false)}>Volver</button>
                </div>
              </div>
            )}

            {!pagoPendiente && !sinPagoEnCurso && avances.length === 0 && !puedeAnular && (
              <p className="text-muted small mb-0">Este pedido está cerrado ({ESTADOS_PEDIDO[pedido.estado].texto.toLowerCase()}).</p>
            )}
            <hr />
            <a className="btn btn-link btn-sm px-0" href={`mailto:${pedido.correoCliente}?subject=${encodeURIComponent(`Tu pedido ${pedido.folio}`)}`}>
              ✉ Escribir al cliente
            </a>
          </aside>
        </div>
      </div>
    </>
  );
}
