import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/atoms/Alert';
import { Cargando } from '../../components/atoms/Cargando';
import { AdminTabs } from '../../components/molecules/AdminTabs';
import { EstadoConsultaBadge } from '../../components/molecules/EstadoConsultaBadge';
import { useAvisosAdmin } from '../../context/AvisosAdminContext';
import { mensajeService } from '../../services/mensajeService';
import type { Consulta, FiltroBandeja } from '../../types/mensaje';
import { formatearFecha } from '../../utils/pedido';

const FILTROS: { valor: FiltroBandeja; texto: string }[] = [
  { valor: '', texto: 'Bandeja de entrada' },
  { valor: 'RECIBIDA', texto: 'Sin leer' },
  { valor: 'RESPONDIDA', texto: 'Respondidos' },
  { valor: 'ARCHIVADA', texto: 'Archivados' },
  { valor: 'TODAS', texto: 'Todos' },
];

/** Ruta protegida: solo ADMIN. Mensajes que llegan por el formulario de contacto. */
export function AdminMensajesPage() {
  const { mensajesSinLeer, correoReal } = useAvisosAdmin();
  const [filtro, setFiltro] = useState<FiltroBandeja>('');
  const [busqueda, setBusqueda] = useState('');
  const [aplicada, setAplicada] = useState('');
  const [consultas, setConsultas] = useState<Consulta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      setConsultas(await mensajeService.listar(filtro, aplicada));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los mensajes.');
    } finally {
      setLoading(false);
    }
  }, [filtro, aplicada]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // La búsqueda se aplica 300 ms después de dejar de escribir
  useEffect(() => {
    const id = window.setTimeout(() => setAplicada(busqueda), 300);
    return () => window.clearTimeout(id);
  }, [busqueda]);

  return (
    <>
      <AdminTabs />
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <span className="lm-eyebrow mb-1" style={{ background: '#fdeee0', color: '#c1600f' }}>Panel</span>
          <h1 className="h3 mb-0">Mensajes de clientes</h1>
          <p className="text-muted small mb-0">{mensajesSinLeer > 0 ? `${mensajesSinLeer} sin leer` : 'Estás al día'}</p>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void cargar()}>↻ Actualizar</button>
      </div>

      {correoReal === false && (
        <Alert variant="warning">
          <strong>Correo en modo simulado.</strong> Las respuestas se guardan, pero no salen a internet porque el servidor SMTP no
          está configurado en el microservicio de notificaciones (perfil <code>correo</code>, ver README).
        </Alert>
      )}

      <div className="lm-panel mb-3">
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <div className="btn-group flex-wrap" role="group" aria-label="Filtrar mensajes">
            {FILTROS.map((f) => (
              <button
                key={f.valor || 'bandeja'} type="button" aria-pressed={filtro === f.valor}
                className={`btn btn-sm ${filtro === f.valor ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setFiltro(f.valor)}
              >
                {f.texto}
              </button>
            ))}
          </div>
          <div className="ms-md-auto flex-grow-1" style={{ maxWidth: 320 }}>
            <label htmlFor="buscar-mensaje" className="visually-hidden">Buscar mensajes</label>
            <input
              id="buscar-mensaje" type="search" className="form-control form-control-sm" placeholder="Buscar por nombre, correo o texto"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading && <Cargando texto="Cargando mensajes…" />}
      {error && <Alert variant="danger">No pudimos cargar los mensajes: {error}</Alert>}
      {!loading && !error && consultas.length === 0 && <Alert variant="info">No hay mensajes en esta vista.</Alert>}
      {!loading && !error && consultas.length > 0 && (
        <ul className="list-unstyled lm-inbox mb-0" aria-label="Mensajes">
          {consultas.map((c) => {
            const nuevo = c.estado === 'RECIBIDA';
            return (
              <li key={c.id} className={`lm-inbox-row${nuevo ? ' nuevo' : ''}`}>
                <Link to={`/admin/mensajes/${c.id}`} className="lm-inbox-link" aria-label={`${nuevo ? 'Sin leer: ' : ''}${c.asunto} de ${c.nombre}`}>
                  <span className="lm-inbox-dot" aria-hidden="true" />
                  <span className="lm-inbox-from">
                    <span className="d-block text-truncate">{c.nombre}</span>
                    <small className="text-muted d-block text-truncate">{c.correo ?? c.telefono ?? 'Sin datos de contacto'}</small>
                  </span>
                  <span className="lm-inbox-body">
                    <span className="d-block text-truncate">{c.asunto}</span>
                    <small className="text-muted d-block text-truncate">{c.mensaje}</small>
                  </span>
                  <span className="lm-inbox-meta">
                    <small className="d-block text-muted">{formatearFecha(c.fecha)}</small>
                    <EstadoConsultaBadge estado={c.estado} />
                    {c.totalRespuestas > 0 && <small className="d-block text-muted">{c.totalRespuestas} {c.totalRespuestas === 1 ? 'respuesta' : 'respuestas'}</small>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
