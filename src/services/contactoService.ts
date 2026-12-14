import type { ContactosValues } from '../utils/Contactos';
import { API, modoDemo } from './config';
import { apiFetch } from './http';
import { mensajesMemoria } from './mensajeService';

export interface ContactoGuardado {
  mensaje: string;
  consulta: {
    id: number;
    nombre: string;
    correo?: string;
    asunto: string;
    mensaje: string;
    estado: string;
    fecha: string;
  };
}

/**
 * Envía el formulario al microservicio de notificaciones (POST /contacto, público), que lo valida,
 * lo guarda en su base de datos y le envía al cliente un acuse de recibo por correo.
 * El ADMIN lo ve en Administración → Mensajes y responde desde ahí.
 * En modo demo (sin backend) se guarda en la bandeja en memoria.
 */
export async function enviarContacto(values: ContactosValues): Promise<ContactoGuardado> {
  const cuerpo = {
    nombre: values.nombre.trim(),
    correo: values.correo.trim(),
    telefono: values.telefono.trim() || null,
    asunto: values.asunto.trim() || 'Consulta general',
    mensaje: values.mensaje.trim(),
  };
  if (modoDemo) {
    const c = mensajesMemoria.registrar({ ...cuerpo, telefono: cuerpo.telefono ?? undefined });
    return { mensaje: 'Consulta recibida', consulta: c };
  }
  return apiFetch<ContactoGuardado>(`${API.notificaciones}/contacto`, { method: 'POST', body: cuerpo });
}
