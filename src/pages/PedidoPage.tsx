import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert } from '../components/atoms/Alert';
import { Cargando } from '../components/atoms/Cargando';
import { EstadoPedidoBadge } from '../components/molecules/EstadoPedidoBadge';
import { SeguimientoPedido } from '../components/molecules/SeguimientoPedido';
import { DetallePedido } from '../components/organisms/DetallePedido';
import { FormularioPago } from '../components/organisms/FormularioPago';
import { Info } from '../data/Info';
import { datosTransferencia, HORAS_RESERVA, ESTADOS_PEDIDO } from '../data/pagos';
import { usePedido } from '../hooks/usePedidos';
import { pedidoService } from '../services/pedidoService';
import { formatCLP } from '../utils/format';
import { METODO_PAGO_VACIO, solicitudDePago, validarMetodoPago } from '../utils/pago';
import type { MetodoPagoValues } from '../utils/pago';
import { formatearFecha, pagoVigente, puedePagar } from '../utils/pedido';

/** Comprobante y seguimiento del pedido (cliente). Permite reintentar el pago o anular si está pendiente. */
export function PedidoPage() {
  const { numero } = useParams<{ numero: string }>();
  const location = useLocation();
  const recienCreado = Boolean((location.state as { recienCreado?: boolean } | null)?.recienCreado);
  const { pedido, pagos, loading, error, recargar } = usePedido(Number(numero));

  const [pagando, setPagando] = useState(false);
  const [pago, setPago] = useState<MetodoPagoValues>(METODO_PAGO_VACIO);
  const [intentado, setIntentado] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [confirmarAnular, setConfirmarAnular] = useState(false);

  if (loading) return <Cargando texto="Cargando pedido…" />;
  if (error || !pedido) {
    return (
      <>
        <Alert variant="danger">{error ?? 'No encontramos ese pedido en tu cuenta.'}</Alert>
        <Link to="/mis-pedidos" className="btn btn-outline-primary">Ver mis pedidos</Link>
      </>
    );
  }

  const vigente = pagoVigente(pagos);
  const pagoPendiente = pagos.find((p) => p.estado === 'PENDIENTE');
  const pagable = puedePagar(pedido, pagos);
  const errores = intentado ? validarMetodoPago(pago) : {};

  const reintentar = async (e: FormEvent) => {
    e.preventDefault();
    setIntentado(true);
    if (Object.keys(validarMetodoPago(pago)).length > 0) return;
    setProcesando(true);
    setAviso(null);
    try {
      const r = await pedidoService.pagar(pedido.id, solicitudDePago(pago, pedido.total));
      if (r.estado === 'RECHAZADO') {
        setAviso({ tipo: 'danger', texto: r.motivo ?? 'El pago fue rechazado.' });
      } else {
        setAviso({ tipo: 'success', texto: r.estado === 'APROBADO' ? '¡Pago aprobado!' : 'Registramos tu pedido. Te avisaremos al confirmar el pago.' });
        setPagando(false);
        setPago(METODO_PAGO_VACIO);
        setIntentado(false);
      }
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err instanceof Error ? err.message : 'No se pudo procesar el pago.' });
    } finally {
      setProcesando(false);
    }
  };

  const anular = async () => {
    setConfirmarAnular(false);
    setProcesando(true);
    try {
      await pedidoService.anular(pedido.id);
      setAviso({ tipo: 'success', texto: 'Anulamos tu pedido y liberamos los productos.' });
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err instanceof Error ? err.message : 'No se pudo anular el pedido.' });
    } finally {
      setProcesando(false);
    }
  };

  const pagado = pedido.estado !== 'PENDIENTE_PAGO' && pedido.estado !== 'ANULADA';
  const titulo = recienCreado
    ? vigente?.estado === 'APROBADO' ? '¡Pago realizado!' : 'Pedido recibido'
    : `Pedido ${pedido.folio}`;

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-lg-9">
        <Link to="/mis-pedidos" className="btn btn-link px-0 mb-2 d-print-none">← Mis pedidos</Link>
        <div className="lm-panel p-4">
          <div className="text-center mb-3">
            <div style={{ fontSize: '3rem' }} aria-hidden="true">{ESTADOS_PEDIDO[pedido.estado].icono}</div>
            <h1 className="h3">{titulo}</h1>
            {recienCreado && <p className="text-muted mb-1">Gracias por tu compra. Te enviamos la confirmación a {pedido.correoCliente}.</p>}
            <p className="text-muted mb-1">Número de pedido</p>
            <p className="h4 mb-2" data-testid="numero-pedido">{pedido.folio}</p>
            <EstadoPedidoBadge estado={pedido.estado} />
            <p className="small text-muted mt-2 mb-0">Realizado el {formatearFecha(pedido.fecha)}</p>
          </div>

          {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}

          <div className="mb-4"><SeguimientoPedido pedido={pedido} /></div>

          {/* Instrucciones mientras el pago está por confirmar */}
          {pagoPendiente?.metodo === 'TRANSFERENCIA' && (
            <Alert variant="info">
              Transfiere {formatCLP(pedido.total)} a {datosTransferencia.banco}, {datosTransferencia.tipoCuenta.toLowerCase()} {datosTransferencia.numeroCuenta}
              {' '}({datosTransferencia.titular}, RUT {datosTransferencia.rut}) indicando el pedido <strong>{pedido.folio}</strong> y
              envía el comprobante a {datosTransferencia.correoComprobante}. Reservado por {HORAS_RESERVA} horas.
            </Alert>
          )}
          {pagoPendiente?.metodo === 'EN_TIENDA' && (
            <Alert variant="info">
              Retira y paga tu pedido en {Info.direccion} dentro de {HORAS_RESERVA} horas, indicando el número <strong>{pedido.folio}</strong>.
            </Alert>
          )}
          {pedido.estado === 'LISTA_PARA_RETIRO' && (
            <Alert variant="success">Tu pedido está listo. Retíralo en {Info.direccion} presentando el número {pedido.folio}.</Alert>
          )}

          <DetallePedido pedido={pedido} pagos={pagos} />

          {/* Pedido pendiente sin pago en curso: reintentar */}
          {pagable && !pagando && (
            <Alert variant="warning">
              Este pedido está reservado pero aún no tiene un pago aprobado.
              <div className="mt-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { setPagando(true); setAviso(null); }}>
                  Pagar ahora
                </button>
              </div>
            </Alert>
          )}
          {pagable && pagando && (
            <form onSubmit={reintentar} noValidate aria-label="Pagar pedido" className="border rounded-3 p-3 mt-3">
              <h2 className="h5">Pagar {formatCLP(pedido.total)}</h2>
              <FormularioPago
                values={pago} onChange={(f, v) => setPago((p) => ({ ...p, [f]: v }))} errors={errores}
                total={pedido.total} permitirTienda={pedido.tipoEntrega === 'RETIRO'} folio={pedido.folio} disabled={procesando}
              />
              <div className="d-flex gap-2 mt-3">
                <button type="submit" className="btn btn-primary" disabled={procesando}>
                  {procesando ? 'Procesando…' : pago.metodo === 'transferencia' || pago.metodo === 'tienda' ? 'Confirmar' : `Pagar ${formatCLP(pedido.total)}`}
                </button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setPagando(false)} disabled={procesando}>Cancelar</button>
              </div>
            </form>
          )}

          {confirmarAnular && (
            <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2" role="alertdialog">
              <span className="me-auto">¿Anular el pedido {pedido.folio}? Los productos vuelven a quedar disponibles.</span>
              <button type="button" className="btn btn-danger btn-sm" onClick={anular}>Sí, anular</button>
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setConfirmarAnular(false)}>Volver</button>
            </div>
          )}

          <div className="d-flex flex-wrap gap-2 justify-content-center mt-4 d-print-none">
            <Link to="/" className="btn btn-primary">Seguir comprando</Link>
            <button type="button" className="btn btn-outline-secondary" onClick={() => window.print()}>Imprimir comprobante</button>
            {pedido.estado === 'PENDIENTE_PAGO' && !confirmarAnular && (
              <button type="button" className="btn btn-outline-danger" onClick={() => setConfirmarAnular(true)} disabled={procesando}>
                Anular pedido
              </button>
            )}
            <Link to="/contacto" className="btn btn-link">¿Dudas? Escríbenos</Link>
          </div>
          {pagado && <p className="small text-muted text-center mt-3 mb-0">Te avisaremos por correo cada vez que tu pedido cambie de estado.</p>}
        </div>
      </div>
    </div>
  );
}
