/**
 * Bandeja de mensajes del ADMIN (consultas del formulario de contacto) y respuesta por correo.
 * Microservicio de NOTIFICACIONES (3006). Mismo patrón Repository: API real o memoria (pruebas/demo).
 */
import type {
  Consulta, ConsultaDetalle, EstadoConsulta, FiltroBandeja, NuevaRespuesta, RespuestaConsulta, ResumenBandeja,
} from '../types/mensaje';
import { API, modoDemo, usarDatosEnMemoria } from './config';
import { ApiError, apiFetch } from './http';
import { leerSesion } from './sesion';

export interface MensajeRepository {
  listar(filtro?: FiltroBandeja, q?: string): Promise<Consulta[]>;
  resumen(): Promise<ResumenBandeja>;
  detalle(id: number): Promise<ConsultaDetalle | undefined>;
  marcar(id: number, estado: EstadoConsulta): Promise<ConsultaDetalle>;
  responder(id: number, r: NuevaRespuesta): Promise<ConsultaDetalle>;
}

// ----------------------------------------------------------------------------- API REST

export const mensajesApi: MensajeRepository = {
  listar(filtro = '', q = '') {
    const params = new URLSearchParams();
    if (filtro) params.set('estado', filtro);
    if (q.trim()) params.set('q', q.trim());
    const qs = params.toString();
    return apiFetch<Consulta[]>(`${API.notificaciones}/contacto${qs ? `?${qs}` : ''}`, { auth: true });
  },
  resumen: () => apiFetch<ResumenBandeja>(`${API.notificaciones}/contacto/resumen`, { auth: true }),
  async detalle(id) {
    try {
      return await apiFetch<ConsultaDetalle>(`${API.notificaciones}/contacto/${id}`, { auth: true });
    } catch (e) {
      if (e instanceof ApiError && e.estado === 404) return undefined;
      throw e;
    }
  },
  marcar: (id, estado) =>
    apiFetch<ConsultaDetalle>(`${API.notificaciones}/contacto/${id}`, { method: 'PUT', auth: true, body: { estado } }),
  responder: (id, r) =>
    apiFetch<ConsultaDetalle>(`${API.notificaciones}/contacto/${id}/respuestas`, {
      method: 'POST',
      auth: true,
      body: { asunto: r.asunto?.trim() || undefined, mensaje: r.mensaje.trim(), citarOriginal: r.citarOriginal ?? true },
    }),
};

// ----------------------------------------------------------------------------- En memoria

const CLAVE_DEMO = 'lm_mensajes_demo';
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

const ejemplos = (): { consultas: Consulta[]; respuestas: RespuestaConsulta[] } => ({
  consultas: [
    {
      id: 3, nombre: 'María González', correo: 'maria.gonzalez@ejemplo.cl', telefono: '+56 9 8765 4321',
      asunto: 'Cotización de materiales', estado: 'RECIBIDA', fecha: hace(2), totalRespuestas: 0,
      mensaje: 'Hola, necesito cotizar 40 sacos de cemento y 10 barras de fierro de 10 mm para una ampliación. ¿Tienen despacho a Coquimbo?',
    },
    {
      id: 2, nombre: 'Pedro Rojas', correo: 'pedro.rojas@ejemplo.cl', asunto: 'Consulta desde el sitio web',
      estado: 'LEIDA', fecha: hace(26), totalRespuestas: 0,
      mensaje: '¿Cuándo vuelve a haber stock del taladro percutor? Lo necesito para la próxima semana.',
    },
    {
      id: 1, nombre: 'Constructora Elqui', correo: 'compras@constructoraelqui.cl', asunto: 'Estado de mi pedido',
      estado: 'RESPONDIDA', fecha: hace(72), totalRespuestas: 1, ultimaRespuesta: hace(70),
      mensaje: 'Buenas tardes, quería saber si el pedido B-000012 ya está listo para retiro.',
    },
  ],
  respuestas: [
    {
      id: 1, idConsulta: 1, para: 'compras@constructoraelqui.cl', asunto: 'Re: Estado de mi pedido',
      mensaje: 'Hola, sí: su pedido está listo para retiro en el local. Saludos.', autorCorreo: 'admin@ferreteria.cl',
      autorNombre: 'Administrador Los Maestros', estadoEnvio: 'SIMULADA', fecha: hace(70),
    },
  ],
});

let datos = ejemplos();

function cargarDemo() {
  if (!modoDemo) return;
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_DEMO) ?? 'null') as typeof datos | null;
    if (d && Array.isArray(d.consultas) && Array.isArray(d.respuestas)) datos = d;
  } catch { /* se usan los ejemplos */ }
}
function guardarDemo() {
  if (!modoDemo) return;
  try {
    localStorage.setItem(CLAVE_DEMO, JSON.stringify(datos));
  } catch { /* sin almacenamiento */ }
}
cargarDemo();

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

function soloAdmin() {
  const s = leerSesion();
  if (!s) throw new ApiError(401, 'Debes iniciar sesión.');
  if (s.usuario.rol !== 'ADMIN') throw new ApiError(403, 'No tienes permisos para esta acción.');
  return s.usuario;
}

function consulta(id: number): Consulta {
  const c = datos.consultas.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Consulta no encontrada');
  return c;
}

const detalleDe = (id: number): ConsultaDetalle => ({
  consulta: consulta(id),
  respuestas: datos.respuestas.filter((r) => r.idConsulta === id).sort((a, b) => a.fecha.localeCompare(b.fecha)),
});

export const mensajesMemoria: MensajeRepository & {
  reset(): void;
  /** Lo usa el formulario de contacto en modo demo. */
  registrar(c: Pick<Consulta, 'nombre' | 'correo' | 'telefono' | 'asunto' | 'mensaje'>): Consulta;
} = {
  async listar(filtro = '', q = '') {
    soloAdmin();
    const b = normalizar(q.trim());
    return copia(
      datos.consultas
        .filter((c) => (filtro === '' ? c.estado !== 'ARCHIVADA' : filtro === 'TODAS' || c.estado === filtro))
        .filter((c) => !b || normalizar(`${c.nombre} ${c.correo ?? ''} ${c.asunto} ${c.mensaje}`).includes(b))
        .sort((a, b2) => b2.fecha.localeCompare(a.fecha)),
    );
  },
  async resumen() {
    soloAdmin();
    const n = (e: EstadoConsulta) => datos.consultas.filter((c) => c.estado === e).length;
    return {
      total: datos.consultas.length, sinLeer: n('RECIBIDA'), leidas: n('LEIDA'), respondidas: n('RESPONDIDA'),
      archivadas: n('ARCHIVADA'), correoReal: false,
    };
  },
  async detalle(id) {
    soloAdmin();
    try {
      return copia(detalleDe(id));
    } catch {
      return undefined;
    }
  },
  async marcar(id, estado) {
    soloAdmin();
    const c = consulta(id);
    c.estado = estado;
    c.fechaActualizacion = new Date().toISOString();
    guardarDemo();
    return copia(detalleDe(id));
  },
  async responder(id, r) {
    const admin = soloAdmin();
    const c = consulta(id);
    if (!c.correo) throw new ApiError(409, 'Esta consulta no tiene correo de contacto');
    const mensaje = r.mensaje.trim();
    if (!mensaje) throw new ApiError(400, 'Escribe la respuesta');
    if (mensaje.length > 5000) throw new ApiError(400, 'La respuesta admite hasta 5000 caracteres');
    const asunto = r.asunto?.trim() || (/^re:/i.test(c.asunto) ? c.asunto : `Re: ${c.asunto}`);
    const ahora = new Date().toISOString();
    datos.respuestas.push({
      id: datos.respuestas.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      idConsulta: id, para: c.correo, asunto, mensaje, autorCorreo: admin.correo, autorNombre: admin.nombre,
      estadoEnvio: 'SIMULADA', fecha: ahora,
    });
    c.estado = 'RESPONDIDA';
    c.totalRespuestas += 1;
    c.ultimaRespuesta = ahora;
    c.fechaActualizacion = ahora;
    guardarDemo();
    return copia(detalleDe(id));
  },
  registrar(nueva) {
    const c: Consulta = {
      ...nueva,
      id: datos.consultas.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      estado: 'RECIBIDA',
      fecha: new Date().toISOString(),
      totalRespuestas: 0,
    };
    datos.consultas.unshift(c);
    guardarDemo();
    return copia(c);
  },
  reset() {
    datos = ejemplos();
  },
};

// ----------------------------------------------------------------------------- Fachada

const fuente = (): MensajeRepository => (usarDatosEnMemoria ? mensajesMemoria : mensajesApi);

export const mensajeService: MensajeRepository & { reset(): void } = {
  listar: (filtro, q) => fuente().listar(filtro, q),
  resumen: () => fuente().resumen(),
  detalle: (id) => fuente().detalle(id),
  marcar: (id, estado) => fuente().marcar(id, estado),
  responder: (id, r) => fuente().responder(id, r),
  reset: () => mensajesMemoria.reset(),
};
