export interface ContactosValues {
  nombre: string;
  correo: string;
  telefono: string;
  asunto: string;
  mensaje: string;
}

export type ContactErrors = Partial<Record<keyof ContactosValues, string>>;

/** Motivos del formulario: ayudan al ADMIN a ordenar la bandeja de mensajes. */
export const ASUNTOS_CONTACTO = [
  'Consulta general',
  'Cotización',
  'Estado de mi pedido',
  'Stock de un producto',
  'Reclamo o devolución',
];

export const EMPTY_CONTACT: ContactosValues = { nombre: '', correo: '', telefono: '', asunto: ASUNTOS_CONTACTO[0], mensaje: '' };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valida el formulario de contacto (mismas reglas que el microservicio de notificaciones).
 * El correo es obligatorio: la tienda responde por correo.
 */
export function validateContact(v: ContactosValues): ContactErrors {
  const errors: ContactErrors = {};
  const nombre = v.nombre.trim();
  const mensaje = v.mensaje.trim();
  const correo = v.correo.trim();
  const digitos = v.telefono.replace(/\D/g, '');
  if (!nombre) errors.nombre = 'El nombre es obligatorio.';
  else if (nombre.length > 100) errors.nombre = 'El nombre no puede superar los 100 caracteres.';
  if (!correo) errors.correo = 'El correo es obligatorio para poder responderte.';
  else if (!EMAIL_REGEX.test(correo)) errors.correo = 'Ingresa un correo válido.';
  if (v.telefono.trim() && (digitos.length < 8 || digitos.length > 12 || v.telefono.trim().length > 20)) {
    errors.telefono = 'Ingresa un teléfono válido (ej: +56 9 1234 5678).';
  }
  if (!mensaje) errors.mensaje = 'El mensaje es obligatorio.';
  else if (mensaje.length > 500) errors.mensaje = 'El mensaje no puede superar los 500 caracteres.';
  return errors;
}
