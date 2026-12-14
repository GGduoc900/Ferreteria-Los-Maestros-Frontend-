import { CUOTAS_DISPONIBLES, datosTransferencia, HORAS_RESERVA, METODOS_PAGO, TARJETA_RECHAZADA_DE_PRUEBA } from '../../data/pagos';
import type { MetodoPago } from '../../types/cart';
import { formatCLP } from '../../utils/format';
import { detectarMarca, esTarjeta, formatearNumeroTarjeta, formatearVencimiento, soloDigitos } from '../../utils/pago';
import type { MetodoPagoValues, PagoErrors } from '../../utils/pago';
import { Alert } from '../atoms/Alert';
import { FormField } from '../molecules/FormField';

interface FormularioPagoProps {
  values: MetodoPagoValues;
  onChange: (campo: keyof MetodoPagoValues, valor: string) => void;
  /** Errores ya filtrados (solo se muestran después de intentar pagar). */
  errors: PagoErrors;
  total: number;
  /** El pago en tienda solo existe para pedidos con retiro en el local. */
  permitirTienda?: boolean;
  /** Folio del pedido, si ya existe (se muestra en las instrucciones de transferencia). */
  folio?: string;
  disabled?: boolean;
}

/**
 * Organismo: selector de método de pago + datos de tarjeta + instrucciones de transferencia o de
 * pago en tienda. Se usa al pagar el carrito y al reintentar el pago de un pedido pendiente.
 * Los datos de la tarjeta se validan aquí (Luhn, vencimiento, CVV) y NO se envían completos al
 * backend: solo los últimos 4 dígitos.
 */
export function FormularioPago({ values, onChange, errors, total, permitirTienda = true, folio, disabled }: FormularioPagoProps) {
  const tarjeta = esTarjeta(values.metodo);
  const marca = detectarMarca(values.numeroTarjeta);
  const set = (campo: keyof MetodoPagoValues) => (v: string) => onChange(campo, v);

  return (
    <fieldset disabled={disabled} className="border-0 p-0 m-0">
      <div role="radiogroup" aria-label="Método de pago" className="d-grid gap-2">
        {METODOS_PAGO.map((m) => {
          const bloqueado = m.id === 'tienda' && !permitirTienda;
          return (
            <label key={m.id} className={`lm-pay-option${values.metodo === m.id ? ' selected' : ''}${bloqueado ? ' disabled' : ''}`}>
              <input
                type="radio" name="metodo" value={m.id} className="form-check-input mt-0"
                checked={values.metodo === m.id} disabled={bloqueado}
                onChange={() => onChange('metodo', m.id as MetodoPago)}
              />
              <span className="lm-pay-icon" aria-hidden="true">{m.icono}</span>
              <span>
                <strong className="d-block">{m.nombre}</strong>
                <small className="text-muted">{bloqueado ? 'Disponible solo con retiro en tienda.' : m.descripcion}</small>
              </span>
            </label>
          );
        })}
      </div>
      {errors.metodo && <div className="invalid-feedback d-block">{errors.metodo}</div>}

      {tarjeta && (
        <div className="mt-4" data-testid="datos-tarjeta">
          <FormField
            id="numeroTarjeta" label={`Número de tarjeta${marca ? ` (${marca})` : ''}`}
            value={values.numeroTarjeta}
            onChange={(v) => set('numeroTarjeta')(formatearNumeroTarjeta(v))}
            error={errors.numeroTarjeta} placeholder="1234 5678 9012 3456" autoComplete="cc-number"
          />
          <FormField
            id="titularTarjeta" label="Nombre del titular" value={values.titularTarjeta}
            onChange={set('titularTarjeta')} error={errors.titularTarjeta} autoComplete="cc-name"
          />
          <div className="row">
            <div className="col-6">
              <FormField
                id="vencimiento" label="Vencimiento" value={values.vencimiento} placeholder="MM/AA"
                onChange={(v) => set('vencimiento')(formatearVencimiento(v))}
                error={errors.vencimiento} autoComplete="cc-exp"
              />
            </div>
            <div className="col-6">
              <FormField
                id="cvv" label="Código de seguridad (CVV)" value={values.cvv} placeholder="123"
                onChange={(v) => set('cvv')(soloDigitos(v).slice(0, 4))}
                error={errors.cvv} autoComplete="cc-csc"
              />
            </div>
          </div>
          {values.metodo === 'credito' && (
            <FormField
              id="cuotas" label="Cuotas" value={values.cuotas} options={CUOTAS_DISPONIBLES}
              onChange={(v) => set('cuotas')(v || '1')} placeholder="1"
            />
          )}
          {values.metodo === 'credito' && Number(values.cuotas) > 1 && (
            <p className="small text-muted">
              {values.cuotas} cuotas de aprox. {formatCLP(Math.ceil(total / Number(values.cuotas)))} (sin interés de la tienda).
            </p>
          )}
          <small className="text-muted d-block">
            🔒 Tus datos de tarjeta no se guardan ni se envían completos: solo los últimos 4 dígitos.
            Pasarela de prueba: 4242 4242 4242 4242 (aprobada) o {TARJETA_RECHAZADA_DE_PRUEBA} (rechazada).
          </small>
        </div>
      )}

      {values.metodo === 'transferencia' && (
        <div className="mt-3">
          <Alert variant="info">
            <strong>Datos para transferir</strong>
            <dl className="row mb-2 mt-2 small">
              <dt className="col-5">Banco</dt><dd className="col-7 mb-1">{datosTransferencia.banco}</dd>
              <dt className="col-5">Tipo de cuenta</dt><dd className="col-7 mb-1">{datosTransferencia.tipoCuenta}</dd>
              <dt className="col-5">N.º de cuenta</dt><dd className="col-7 mb-1">{datosTransferencia.numeroCuenta}</dd>
              <dt className="col-5">Titular</dt><dd className="col-7 mb-1">{datosTransferencia.titular}</dd>
              <dt className="col-5">RUT</dt><dd className="col-7 mb-1">{datosTransferencia.rut}</dd>
            </dl>
            <small>
              Transfiere {formatCLP(total)} e indica {folio ? <>el pedido <strong>{folio}</strong></> : 'el número de pedido'} en el comentario.
              Envía el comprobante a {datosTransferencia.correoComprobante}. Tu pedido queda reservado por {HORAS_RESERVA} horas;
              lo preparamos cuando confirmemos el pago.
            </small>
          </Alert>
        </div>
      )}

      {values.metodo === 'tienda' && (
        <div className="mt-3">
          <Alert variant="info">
            Reservamos tu pedido por {HORAS_RESERVA} horas. Pagas al retirarlo en el local, en efectivo o con tarjeta.
          </Alert>
        </div>
      )}
    </fieldset>
  );
}
