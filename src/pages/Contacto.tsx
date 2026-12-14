import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert } from '../components/atoms/Alert';
import { Button } from '../components/atoms/Button';
import { FormField } from '../components/molecules/FormField';
import { useAuthOpcional } from '../context/AuthContext';
import { Info } from '../data/Info';
import { ASUNTOS_CONTACTO, EMPTY_CONTACT, validateContact } from '../utils/Contactos';
import type { ContactosValues } from '../utils/Contactos';
import { enviarContacto } from '../services/contactoService';

const MAX_MENSAJE = 500;

export function Contacto() {
  const usuario = useAuthOpcional()?.usuario;
  // Con sesión iniciada se completan nombre y correo
  const inicial = (): ContactosValues => ({ ...EMPTY_CONTACT, nombre: usuario?.nombre ?? '', correo: usuario?.correo ?? '' });
  const [values, setValues] = useState<ContactosValues>(inicial);
  const [submitted, setSubmitted] = useState(false);
  const [sent, setSent] = useState<{ id: number; correo: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const errors = validateContact(values);
  const show = (field: keyof ContactosValues) => (submitted ? errors[field] : undefined);
  const set = (field: keyof ContactosValues) => (value: string) => {
    setSent(null);
    setSendError(null);
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    setSending(true);
    setSendError(null);
    try {
      // Microservicio de notificaciones: guarda la consulta y la deja en la bandeja del ADMIN
      const r = await enviarContacto(values);
      setSent({ id: r?.consulta?.id ?? 0, correo: values.correo.trim() });
      setValues(inicial());
      setSubmitted(false);
    } catch {
      setSendError('No pudimos enviar tu mensaje. Inténtalo nuevamente en unos minutos.');
    } finally {
      setSending(false);
    }
  };

  const restantes = MAX_MENSAJE - values.mensaje.length;

  return (
    <>
      <section className="lm-hero mb-4">
        <span className="lm-eyebrow">Contacto</span>
        <h1>Contáctanos</h1>
        <p>¿Tienes dudas sobre algún producto, una cotización o tu pedido? Escríbenos y te respondemos a tu correo.</p>
      </section>

      <div className="row g-4">
        <div className="col-12 col-lg-5">
          <div className="lm-panel p-4 h-100">
            <h2 className="h5 mb-3">Datos de contacto</h2>
            <dl className="mb-0">
              <dt>Teléfono</dt>
              <dd><a href={`tel:${Info.telefono.replace(/\s/g, '')}`}>{Info.telefono}</a></dd>
              <dt>WhatsApp</dt>
              <dd>{Info.whatsapp}</dd>
              <dt>Correo</dt>
              <dd><a href={`mailto:${Info.correo}`}>{Info.correo}</a></dd>
              <dt>Dirección</dt>
              <dd>{Info.direccion}</dd>
              <dt>Horario</dt>
              <dd className="mb-0">{Info.horarios[0].dia}: {Info.horarios[0].horas}</dd>
            </dl>
          </div>
        </div>

        <div className="col-12 col-lg-7">
          <form onSubmit={handleSubmit} noValidate aria-label="Formulario de contacto" className="lm-panel p-4">
            {sendError && <Alert variant="danger">{sendError}</Alert>}
            {sent && (
              <Alert variant="success">
                ¡Gracias! Recibimos tu mensaje{sent.id ? ` (consulta #${sent.id})` : ''} y te responderemos a {sent.correo}.
              </Alert>
            )}
            <FormField id="nombre-contacto" label="Nombre completo" value={values.nombre} error={show('nombre')} onChange={set('nombre')} autoComplete="name" />
            <div className="row">
              <div className="col-12 col-md-7">
                <FormField id="correo-contacto" label="Correo" type="email" value={values.correo} error={show('correo')} onChange={set('correo')} placeholder="tucorreo@ejemplo.cl" autoComplete="email" />
              </div>
              <div className="col-12 col-md-5">
                <FormField id="telefono-contacto" label="Teléfono (opcional)" value={values.telefono} error={show('telefono')} onChange={set('telefono')} placeholder="+56 9 1234 5678" autoComplete="tel" />
              </div>
            </div>
            <FormField
              id="asunto-contacto" label="Asunto" value={values.asunto} options={ASUNTOS_CONTACTO}
              onChange={(v) => set('asunto')(v || ASUNTOS_CONTACTO[0])} placeholder="Selecciona un asunto"
            />
            <div className="mb-3">
              <label htmlFor="mensaje-contacto" className="form-label fw-semibold">Mensaje</label>
              <textarea
                id="mensaje-contacto"
                rows={5}
                maxLength={MAX_MENSAJE}
                className={`form-control${show('mensaje') ? ' is-invalid' : ''}`}
                aria-invalid={Boolean(show('mensaje'))}
                aria-describedby="mensaje-contacto-ayuda"
                value={values.mensaje}
                onChange={(e) => set('mensaje')(e.target.value)}
              />
              {show('mensaje') && <div className="invalid-feedback d-block">{show('mensaje')}</div>}
              <div id="mensaje-contacto-ayuda" className={`form-text text-end${restantes < 50 ? ' text-warning-emphasis' : ''}`}>
                {restantes} caracteres disponibles
              </div>
            </div>
            <Button type="submit" variant="primary" disabled={sending}>{sending ? 'Enviando…' : 'Enviar mensaje'}</Button>
          </form>
        </div>
      </div>
    </>
  );
}

export default Contacto;
