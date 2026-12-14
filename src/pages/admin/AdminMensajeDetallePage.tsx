import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert } from '../../components/atoms/Alert';
import { Cargando } from '../../components/atoms/Cargando';
import { AdminTabs } from '../../components/molecules/AdminTabs';
import { EstadoConsultaBadge, EstadoEnvioBadge } from '../../components/molecules/EstadoConsultaBadge';
import { useAuth } from '../../context/AuthContext';
import { useAvisosAdmin } from '../../context/AvisosAdminContext';
import { Info } from '../../data/Info';
import { ENTREGA_POR_DEFECTO } from '../../data/pagos';
import { formatCLP } from '../../utils/format';
import { mensajeService } from '../../services/mensajeService';
import type { ConsultaDetalle, EstadoConsulta } from '../../types/mensaje';
import { formatearFecha } from '../../utils/pedido';

const MAX_RESPUESTA = 5000;

/** Respuestas frecuentes: se insertan en el mensaje y se pueden editar antes de enviar. */
const PLANTILLAS: { nombre: string; texto: string }[] = [
  { nombre: 'Cotización', texto: 'Te adjuntamos la cotización de los productos que consultaste:\n\n- \n\nLos precios incluyen IVA y la cotización es válida por 7 días.' },
  { nombre: 'Stock', texto: 'Revisamos el stock y el producto que buscas estará disponible a partir del ____. Si quieres, te lo reservamos.' },
  { nombre: 'Estado del pedido', texto: 'Revisamos tu pedido y su estado actual es: ____. Puedes seguirlo en «Mis pedidos» del sitio.' },
  {
    nombre: 'Despacho',
    texto: `Despachamos a ${ENTREGA_POR_DEFECTO.comunasDespacho.join(' y ')}. El despacho es gratis en compras desde ${formatCLP(ENTREGA_POR_DEFECTO.despachoGratisDesde)}; bajo ese monto cuesta ${formatCLP(ENTREGA_POR_DEFECTO.costoDespacho)}.`,
  },
];

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? '';

/** Ruta protegida: solo ADMIN. Lee un mensaje y lo responde por correo a quien lo escribió. */
export function AdminMensajeDetallePage() {
  const { id } = useParams<{ id: string }>();
  const idNum = Number(id);
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { refrescar } = useAvisosAdmin();

  const [detalle, setDetalle] = useState<ConsultaDetalle | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [asunto, setAsunto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [citar, setCitar] = useState(true);
  const [intentado, setIntentado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'danger' | 'warning'; texto: string } | null>(null);
  const marcada = useRef(false);

  const firma = `\n\nSaludos,\n${usuario?.nombre ?? 'Equipo'}\n${Info.nombre}\n${Info.telefono}`;

  const cargar = useCallback(async () => {
    try {
      let d = await mensajeService.detalle(idNum);
      // Al abrir un mensaje nuevo se marca como leído (una sola vez)
      if (d && d.consulta.estado === 'RECIBIDA' && !marcada.current) {
        marcada.current = true;
        d = await mensajeService.marcar(idNum, 'LEIDA');
        refrescar();
      }
      setDetalle(d);
      if (d) {
        const c = d.consulta;
        setAsunto((a) => a || (/^re:/i.test(c.asunto) ? c.asunto : `Re: ${c.asunto}`));
        setMensaje((m) => m || `Hola ${primerNombre(c.nombre)},\n\nGracias por escribirnos.${firma}`);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el mensaje.');
    } finally {
      setLoading(false);
    }
  }, [idNum, refrescar, firma]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) return <><AdminTabs /><Cargando texto="Cargando mensaje…" /></>;
  if (error || !detalle) {
    return (
      <>
        <AdminTabs />
        <Alert variant="danger">{error ?? 'Mensaje no encontrado.'}</Alert>
        <Link to="/admin/mensajes" className="btn btn-outline-primary">Volver a mensajes</Link>
      </>
    );
  }

  const { consulta: c, respuestas } = detalle;
  const errorMensaje = !mensaje.trim() ? 'Escribe la respuesta.' : mensaje.length > MAX_RESPUESTA ? `Máximo ${MAX_RESPUESTA} caracteres.` : null;
  const errorAsunto = asunto.length > 150 ? 'Máximo 150 caracteres.' : null;

  const insertarPlantilla = (texto: string) => {
    // Se inserta antes de la firma si el mensaje aún la tiene
    setMensaje((m) => {
      const i = m.lastIndexOf('\n\nSaludos,');
      return i >= 0 ? `${m.slice(0, i).trimEnd()}\n\n${texto}${m.slice(i)}` : `${m.trimEnd()}\n\n${texto}`;
    });
  };

  const responder = async (e: FormEvent) => {
    e.preventDefault();
    setIntentado(true);
    if (errorMensaje || errorAsunto) return;
    setEnviando(true);
    setAviso(null);
    try {
      const d = await mensajeService.responder(c.id, { asunto, mensaje, citarOriginal: citar });
      setDetalle(d);
      const ultima = d.respuestas[d.respuestas.length - 1];
      setAviso(
        ultima?.estadoEnvio === 'SIMULADA'
          ? { tipo: 'warning', texto: `Respuesta registrada. El correo a ${c.correo} se simuló porque el servidor SMTP no está configurado.` }
          : { tipo: 'success', texto: `Respuesta enviada a ${c.correo}.` },
      );
      setMensaje(`Hola ${primerNombre(c.nombre)},\n\n${firma}`);
      setIntentado(false);
      refrescar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err instanceof Error ? err.message : 'No se pudo enviar la respuesta.' });
    } finally {
      setEnviando(false);
    }
  };

  const cambiarEstado = async (estado: EstadoConsulta, volver = false) => {
    try {
      setDetalle(await mensajeService.marcar(c.id, estado));
      refrescar();
      if (volver) navigate('/admin/mensajes');
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err instanceof Error ? err.message : 'No se pudo actualizar el mensaje.' });
    }
  };

  return (
    <>
      <AdminTabs />
      <Link to="/admin/mensajes" className="btn btn-link px-0 mb-2">← Mensajes</Link>

      <div className="row g-4">
        <div className="col-12 col-lg-8">
          <article className="lm-panel p-4 mb-4" aria-labelledby="asunto-consulta">
            <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
              <h1 className="h4 mb-0" id="asunto-consulta">{c.asunto}</h1>
              <EstadoConsultaBadge estado={c.estado} />
            </div>
            <p className="small text-muted mb-3">Consulta #{c.id} · {formatearFecha(c.fecha)}</p>
            <div className="lm-mensaje-original">{c.mensaje}</div>
          </article>

          <section aria-label="Conversación" className="mb-4">
            {respuestas.length === 0 && <p className="text-muted small">Aún no has respondido este mensaje.</p>}
            {respuestas.map((r) => (
              <article key={r.id} className="lm-respuesta" data-testid="respuesta">
                <div className="d-flex flex-wrap justify-content-between gap-2 small mb-1">
                  <span><strong>{r.autorNombre ?? r.autorCorreo ?? 'Tienda'}</strong> → {r.para}</span>
                  <span className="text-muted">{formatearFecha(r.fecha)}</span>
                </div>
                <div className="small fw-semibold mb-1">{r.asunto}</div>
                <div className="lm-mensaje-texto">{r.mensaje}</div>
                <div className="mt-2">
                  <EstadoEnvioBadge estado={r.estadoEnvio} />
                  {r.errorEnvio && <small className="text-danger ms-2">{r.errorEnvio}</small>}
                </div>
              </article>
            ))}
          </section>

          {c.correo ? (
            <form onSubmit={responder} noValidate aria-label="Responder por correo" className="lm-panel p-4">
              <h2 className="h5 mb-3">Responder por correo</h2>
              {aviso && <Alert variant={aviso.tipo}>{aviso.texto}</Alert>}
              <div className="mb-2 small"><span className="text-muted">Para:</span> {c.nombre} &lt;{c.correo}&gt;</div>
              <div className="mb-3">
                <label htmlFor="asunto-respuesta" className="form-label fw-semibold">Asunto</label>
                <input
                  id="asunto-respuesta" className={`form-control${intentado && errorAsunto ? ' is-invalid' : ''}`} maxLength={150}
                  value={asunto} onChange={(e) => setAsunto(e.target.value)} disabled={enviando}
                />
                {intentado && errorAsunto && <div className="invalid-feedback d-block">{errorAsunto}</div>}
              </div>
              <div className="mb-2 d-flex flex-wrap gap-1 align-items-center">
                <small className="text-muted me-1">Plantillas:</small>
                {PLANTILLAS.map((p) => (
                  <button key={p.nombre} type="button" className="btn btn-outline-secondary btn-sm py-0" onClick={() => insertarPlantilla(p.texto)} disabled={enviando}>
                    {p.nombre}
                  </button>
                ))}
              </div>
              <div className="mb-3">
                <label htmlFor="mensaje-respuesta" className="form-label fw-semibold">Mensaje</label>
                <textarea
                  id="mensaje-respuesta" rows={9} maxLength={MAX_RESPUESTA}
                  className={`form-control${intentado && errorMensaje ? ' is-invalid' : ''}`}
                  value={mensaje} onChange={(e) => setMensaje(e.target.value)} disabled={enviando}
                />
                {intentado && errorMensaje && <div className="invalid-feedback d-block">{errorMensaje}</div>}
                <div className="form-text text-end">{MAX_RESPUESTA - mensaje.length} caracteres disponibles</div>
              </div>
              <div className="form-check mb-3">
                <input id="citar-original" type="checkbox" className="form-check-input" checked={citar} onChange={(e) => setCitar(e.target.checked)} disabled={enviando} />
                <label htmlFor="citar-original" className="form-check-label">Incluir el mensaje original al final del correo</label>
              </div>
              <button type="submit" className="btn btn-primary" disabled={enviando}>
                {enviando && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                {enviando ? 'Enviando…' : 'Enviar respuesta'}
              </button>
            </form>
          ) : (
            <Alert variant="info">
              Este mensaje no tiene correo de contacto.{c.telefono ? ` Comunícate al ${c.telefono}.` : ''}
            </Alert>
          )}
        </div>

        <div className="col-12 col-lg-4">
          <aside className="lm-panel p-4 lm-sticky" aria-label="Datos del cliente">
            <h2 className="h6 text-uppercase text-muted">Cliente</h2>
            <p className="fw-semibold mb-1">{c.nombre}</p>
            {c.correo && <p className="mb-1 small"><a href={`mailto:${c.correo}`}>{c.correo}</a></p>}
            {c.telefono && <p className="mb-3 small"><a href={`tel:${c.telefono.replace(/\s/g, '')}`}>{c.telefono}</a></p>}
            <div className="d-grid gap-2">
              {c.estado !== 'ARCHIVADA' ? (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => cambiarEstado('ARCHIVADA', true)}>Archivar</button>
              ) : (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => cambiarEstado(respuestas.length > 0 ? 'RESPONDIDA' : 'LEIDA')}>Mover a la bandeja</button>
              )}
              {c.estado !== 'RECIBIDA' && (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => cambiarEstado('RECIBIDA', true)}>Marcar como no leído</button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
