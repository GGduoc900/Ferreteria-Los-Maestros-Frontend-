import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Alert } from '../components/atoms/Alert';
import { FormField } from '../components/molecules/FormField';
import { ResumenPedido } from '../components/molecules/ResumenPedido';
import { FormularioPago } from '../components/organisms/FormularioPago';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Info } from '../data/Info';
import { METODOS_PAGO } from '../data/pagos';
import { useOpcionesEntrega } from '../hooks/useOpcionesEntrega';
import { ApiError } from '../services/http';
import { pedidoService } from '../services/pedidoService';
import type { TipoEntrega } from '../types/cart';
import { formatCLP } from '../utils/format';
import { METODO_PAGO_VACIO, solicitudDePago, validarDatosComprador, validarMetodoPago } from '../utils/pago';
import type { MetodoPagoValues, PagoErrors } from '../utils/pago';
import { costoDespacho, faltaParaDespachoGratis } from '../utils/pedido';

/**
 * Pedido creado en un intento anterior cuyo pago fue rechazado (o se interrumpió). Se reutiliza si
 * el carrito y los datos no cambiaron, para no reservar el stock dos veces.
 */
const CLAVE_PENDIENTE = 'lm_checkout_pendiente';
interface PedidoPendiente { id: number; folio: string; total: number; firma: string }

const leerPendiente = (): PedidoPendiente | null => {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_PENDIENTE) ?? 'null') as PedidoPendiente | null;
  } catch {
    return null;
  }
};
const guardarPendiente = (p: PedidoPendiente | null) => {
  try {
    if (p) sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(p));
    else sessionStorage.removeItem(CLAVE_PENDIENTE);
  } catch { /* sin almacenamiento */ }
};

interface EntregaValues {
  tipo: TipoEntrega;
  direccion: string;
  comuna: string;
  notas: string;
}

export function CheckoutPage() {
  const { items, total: subtotal, vaciar } = useCart();
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const opciones = useOpcionesEntrega();
  const finalizado = useRef(false); // evita redirigir a /carrito justo después de pagar

  const [datos, setDatos] = useState({ nombre: usuario?.nombre ?? '', correo: usuario?.correo ?? '', telefono: '' });
  const [entrega, setEntrega] = useState<EntregaValues>({ tipo: 'RETIRO', direccion: '', comuna: '', notas: '' });
  const [pago, setPago] = useState<MetodoPagoValues>(METODO_PAGO_VACIO);
  const [submitted, setSubmitted] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [errorPago, setErrorPago] = useState<string | null>(null);

  if (items.length === 0 && !finalizado.current) return <Navigate to="/carrito" replace />;

  const despacho = costoDespacho(entrega.tipo, subtotal, opciones);
  const totalFinal = subtotal + despacho;

  // ---------------------------------------------------------------- validación
  const erroresEntrega: Partial<Record<keyof EntregaValues, string>> = {};
  if (entrega.tipo === 'DESPACHO') {
    if (entrega.direccion.trim().length < 5) erroresEntrega.direccion = 'Ingresa la dirección (calle, número y depto. si aplica).';
    if (!entrega.comuna) erroresEntrega.comuna = 'Elige la comuna.';
  }
  if (entrega.notas.length > 300) erroresEntrega.notas = 'Máximo 300 caracteres.';
  const errores: PagoErrors = { ...validarDatosComprador(datos), ...validarMetodoPago(pago) };
  const hayErrores = Object.keys(errores).length > 0 || Object.keys(erroresEntrega).length > 0;
  const mostrar = <T extends object>(e: T) => (submitted ? e : ({} as T));
  const ver = mostrar(errores);
  const verEntrega = mostrar(erroresEntrega);

  // ---------------------------------------------------------------- cambios
  const limpiarError = () => setErrorPago(null);
  const setDato = (f: keyof typeof datos) => (v: string) => { limpiarError(); setDatos((d) => ({ ...d, [f]: v })); };
  const setEnt = (f: keyof EntregaValues) => (v: string) => { limpiarError(); setEntrega((d) => ({ ...d, [f]: v })); };
  const elegirEntrega = (tipo: TipoEntrega) => {
    limpiarError();
    setEntrega((d) => ({ ...d, tipo }));
    // El pago en tienda solo existe con retiro
    if (tipo === 'DESPACHO' && pago.metodo === 'tienda') setPago((p) => ({ ...p, metodo: '' }));
  };
  const setPagoCampo = (f: keyof MetodoPagoValues, v: string) => { limpiarError(); setPago((p) => ({ ...p, [f]: v })); };

  // ---------------------------------------------------------------- pagar
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (hayErrores || !pago.metodo) return;
    setProcesando(true);
    setErrorPago(null);

    const datosPedido = {
      nombre: datos.nombre,
      telefono: datos.telefono,
      entrega: { tipo: entrega.tipo, direccion: entrega.direccion, comuna: entrega.comuna },
      notas: entrega.notas,
    };
    const firma = JSON.stringify({ i: items.map((i) => [i.product.codigo, i.cantidad]), d: datosPedido });

    try {
      // 1) Pedido (reserva el stock). Se reutiliza el de un intento rechazado si nada cambió.
      let pendiente = leerPendiente();
      if (pendiente && pendiente.firma !== firma) {
        await pedidoService.anular(pendiente.id, 'Reemplazado por un pedido nuevo desde el carrito').catch(() => undefined);
        pendiente = null;
        guardarPendiente(null);
      }
      if (!pendiente) {
        const p = await pedidoService.crear(items, datosPedido);
        pendiente = { id: p.id, folio: p.folio, total: p.total, firma };
        guardarPendiente(pendiente);
      }

      // 2) Pago
      let resultado;
      try {
        resultado = await pedidoService.pagar(pendiente.id, solicitudDePago(pago, pendiente.total));
      } catch (err) {
        // El pedido guardado ya no se puede pagar (anulado o pagado en otra pestaña): se descarta
        if (err instanceof ApiError && (err.estado === 404 || err.estado === 409)) guardarPendiente(null);
        throw err;
      }

      if (resultado.estado === 'RECHAZADO') {
        setErrorPago(
          `${resultado.motivo ?? 'El pago fue rechazado.'} Tu pedido ${pendiente.folio} sigue reservado: ` +
            'puedes intentar con otra tarjeta o elegir otro método.',
        );
        setProcesando(false);
        return;
      }

      // 3) Aprobado o pendiente de confirmación: el pedido queda registrado
      guardarPendiente(null);
      finalizado.current = true;
      vaciar();
      navigate(`/pedido/${pendiente.id}`, { replace: true, state: { recienCreado: true } });
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'No se pudo procesar el pago.';
      setErrorPago(
        err instanceof ApiError && err.estado === 409 && /stock/i.test(mensaje)
          ? `${mensaje}. Revisa las cantidades en tu carrito.`
          : mensaje,
      );
      setProcesando(false);
    }
  };

  const metodoElegido = METODOS_PAGO.find((m) => m.id === pago.metodo);
  const textoBoton = procesando
    ? 'Procesando…'
    : pago.metodo === 'transferencia' || pago.metodo === 'tienda'
      ? 'Confirmar pedido'
      : `Pagar ${formatCLP(totalFinal)}`;
  const falta = faltaParaDespachoGratis(subtotal, opciones);

  return (
    <>
      <Link to="/carrito" className="btn btn-link px-0 mb-2">← Volver al carrito</Link>
      <h1 className="h3 mb-3">Pago</h1>
      <form onSubmit={handleSubmit} noValidate aria-label="Formulario de pago">
        <div className="row g-4">
          <div className="col-12 col-lg-7">
            <section className="lm-panel p-4 mb-4" aria-labelledby="t-datos">
              <h2 className="h5 mb-3" id="t-datos">1. Tus datos</h2>
              <FormField id="nombre" label="Nombre completo" value={datos.nombre} onChange={setDato('nombre')} error={ver.nombre} autoComplete="name" disabled={procesando} />
              <div className="row">
                <div className="col-12 col-md-6">
                  {/* El pedido queda asociado a la cuenta con la que iniciaste sesión */}
                  <FormField id="correo" label="Correo" type="email" value={datos.correo} onChange={setDato('correo')} error={ver.correo} autoComplete="email" disabled />
                </div>
                <div className="col-12 col-md-6">
                  <FormField id="telefono" label="Teléfono" value={datos.telefono} onChange={setDato('telefono')} error={ver.telefono} placeholder="+56 9 1234 5678" autoComplete="tel" disabled={procesando} />
                </div>
              </div>
              <small className="text-muted">Te enviaremos la confirmación y el seguimiento del pedido a {datos.correo}.</small>
            </section>

            <section className="lm-panel p-4 mb-4" aria-labelledby="t-entrega">
              <h2 className="h5 mb-3" id="t-entrega">2. Entrega</h2>
              <div role="radiogroup" aria-labelledby="t-entrega" className="d-grid gap-2">
                <label className={`lm-pay-option${entrega.tipo === 'RETIRO' ? ' selected' : ''}`}>
                  <input type="radio" name="entrega" className="form-check-input mt-0" checked={entrega.tipo === 'RETIRO'} onChange={() => elegirEntrega('RETIRO')} disabled={procesando} />
                  <span className="lm-pay-icon" aria-hidden="true">🏪</span>
                  <span>
                    <strong className="d-block">Retiro en tienda <span className="text-success">· Gratis</span></strong>
                    <small className="text-muted">{Info.direccion} · {Info.horarios[0].dia} {Info.horarios[0].horas}</small>
                  </span>
                </label>
                <label className={`lm-pay-option${entrega.tipo === 'DESPACHO' ? ' selected' : ''}`}>
                  <input type="radio" name="entrega" className="form-check-input mt-0" checked={entrega.tipo === 'DESPACHO'} onChange={() => elegirEntrega('DESPACHO')} disabled={procesando} />
                  <span className="lm-pay-icon" aria-hidden="true">🚚</span>
                  <span>
                    <strong className="d-block">
                      Despacho a domicilio <span className="text-muted fw-normal">· {costoDespacho('DESPACHO', subtotal, opciones) === 0 ? 'Gratis' : formatCLP(opciones.costoDespacho)}</span>
                    </strong>
                    <small className="text-muted">
                      {opciones.comunasDespacho.join(' y ')}. Gratis desde {formatCLP(opciones.despachoGratisDesde)}
                      {falta > 0 ? ` (te faltan ${formatCLP(falta)})` : ''}.
                    </small>
                  </span>
                </label>
              </div>

              {entrega.tipo === 'DESPACHO' && (
                <div className="row mt-3" data-testid="datos-despacho">
                  <div className="col-12 col-md-8">
                    <FormField id="direccion" label="Dirección" value={entrega.direccion} onChange={setEnt('direccion')} error={verEntrega.direccion} placeholder="Calle, número, depto." autoComplete="street-address" disabled={procesando} />
                  </div>
                  <div className="col-12 col-md-4">
                    <FormField id="comuna" label="Comuna" value={entrega.comuna} options={opciones.comunasDespacho} onChange={setEnt('comuna')} error={verEntrega.comuna} placeholder="Elige" disabled={procesando} />
                  </div>
                </div>
              )}
              <div className="mt-2">
                <label htmlFor="notas" className="form-label fw-semibold">Notas para la tienda (opcional)</label>
                <textarea
                  id="notas" rows={2} maxLength={300} className={`form-control${verEntrega.notas ? ' is-invalid' : ''}`}
                  value={entrega.notas} onChange={(e) => setEnt('notas')(e.target.value)} disabled={procesando}
                  placeholder={entrega.tipo === 'DESPACHO' ? 'Ej: dejar en conserjería, horario preferido…' : 'Ej: retira otra persona…'}
                />
              </div>
            </section>

            <section className="lm-panel p-4" aria-labelledby="t-metodo">
              <h2 className="h5 mb-3" id="t-metodo">3. Método de pago</h2>
              <FormularioPago
                values={pago} onChange={setPagoCampo} errors={ver} total={totalFinal}
                permitirTienda={entrega.tipo === 'RETIRO'} disabled={procesando}
              />
            </section>
          </div>

          <div className="col-12 col-lg-5">
            <aside className="lm-panel p-4 lm-sticky" aria-label="Resumen del pedido">
              <h2 className="h5 mb-3">Resumen</h2>
              <ResumenPedido items={items} total={subtotal} tipoEntrega={entrega.tipo} despacho={despacho} />
              {metodoElegido && <p className="small text-muted mt-3 mb-0">Método: {metodoElegido.nombre}</p>}
              {errorPago && <div className="mt-3"><Alert variant="danger">{errorPago}</Alert></div>}
              {submitted && hayErrores && (
                <div className="mt-3"><Alert variant="warning">Revisa los campos marcados en rojo.</Alert></div>
              )}
              <button type="submit" className="btn btn-primary w-100 mt-3" disabled={procesando}>
                {procesando && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                {textoBoton}
              </button>
              <p className="small text-muted mt-2 mb-0">
                Al confirmar, reservamos el stock de tus productos. Recibirás la confirmación por correo.
              </p>
            </aside>
          </div>
        </div>
      </form>
    </>
  );
}
