import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/atoms/Alert';
import { ProductImage } from '../components/atoms/ProductImage';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCatalogo } from '../hooks/useProducts';
import { useOpcionesEntrega } from '../hooks/useOpcionesEntrega';
import { maxCantidad, subtotalItem } from '../utils/cart';
import type { CambioCarrito } from '../utils/cart';
import { formatCLP } from '../utils/format';
import { getProductImage } from '../utils/image';
import { desglosarIva, faltaParaDespachoGratis } from '../utils/pedido';

const describirCambio = (c: CambioCarrito): string => {
  switch (c.tipo) {
    case 'precio':
      return `${c.nombre}: el precio cambió de ${formatCLP(c.antes ?? 0)} a ${formatCLP(c.ahora ?? 0)}.`;
    case 'stock':
      return `${c.nombre}: solo quedan ${c.ahora} unidades, ajustamos la cantidad.`;
    case 'agotado':
      return `${c.nombre} se agotó y lo quitamos del carrito.`;
    default:
      return `${c.nombre} ya no está disponible y lo quitamos del carrito.`;
  }
};

export function CarritoPage() {
  const { items, cantidad, total, cambiarCantidad, quitar, vaciar, sincronizar } = useCart();
  const { estaAutenticado } = useAuth();
  const navigate = useNavigate();
  const opciones = useOpcionesEntrega();
  const { products: catalogo, loading: cargandoCatalogo } = useCatalogo();
  const [cambios, setCambios] = useState<CambioCarrito[]>([]);
  const sincronizado = useRef(false);

  // Al abrir el carrito se revisan precios y stock vigentes (una vez, cuando llega el catálogo)
  useEffect(() => {
    if (cargandoCatalogo || sincronizado.current || catalogo.length === 0) return;
    sincronizado.current = true;
    setCambios(sincronizar(catalogo));
  }, [cargandoCatalogo, catalogo, sincronizar]);

  if (items.length === 0) {
    return (
      <div className="lm-panel p-5 text-center">
        {cambios.length > 0 && (
          <Alert variant="warning">{cambios.map((c) => <div key={c.codigo}>{describirCambio(c)}</div>)}</Alert>
        )}
        <div style={{ fontSize: '3rem' }} aria-hidden="true">🛒</div>
        <h1 className="h3">Tu carrito está vacío</h1>
        <p className="text-muted">Agrega productos desde el catálogo para armar tu pedido.</p>
        <Link to="/" className="btn btn-primary">Ir al catálogo</Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="h3 mb-3">Carrito de compras</h1>
      {cambios.length > 0 && (
        <Alert variant="warning">
          <strong className="d-block mb-1">Actualizamos tu carrito</strong>
          {cambios.map((c) => <div key={c.codigo} className="small">{describirCambio(c)}</div>)}
        </Alert>
      )}
      <div className="row g-4">
        <div className="col-12 col-lg-8">
          <div className="lm-panel p-0">
            <ul className="list-unstyled mb-0">
              {items.map((i) => {
                const p = i.product;
                const max = maxCantidad(p);
                return (
                  <li key={p.codigo} className="lm-cart-row" data-testid={`item-${p.codigo}`}>
                    <div className="lm-cart-thumb">
                      <ProductImage src={getProductImage(p)} alt={p.nombre} height={80} />
                    </div>
                    <div className="flex-grow-1">
                      <Link to={`/producto/${p.codigo}`} className="fw-semibold text-decoration-none">{p.nombre}</Link>
                      <div className="small text-muted">{p.codigo} · {p.marca} · {formatCLP(p.precioVenta)} c/u</div>
                      {i.cantidad >= max && <div className="small text-warning-emphasis">Máximo disponible: {max}</div>}
                    </div>
                    <div className="lm-qty" role="group" aria-label={`Cantidad de ${p.nombre}`}>
                      <button
                        type="button" className="btn btn-outline-secondary btn-sm"
                        aria-label={`Quitar una unidad de ${p.nombre}`}
                        onClick={() => cambiarCantidad(p.codigo, i.cantidad - 1)}
                      >−</button>
                      <span className="lm-qty-value" aria-live="polite">{i.cantidad}</span>
                      <button
                        type="button" className="btn btn-outline-secondary btn-sm"
                        aria-label={`Agregar una unidad de ${p.nombre}`}
                        disabled={i.cantidad >= max}
                        onClick={() => cambiarCantidad(p.codigo, i.cantidad + 1)}
                      >+</button>
                    </div>
                    <div className="lm-cart-subtotal">{formatCLP(subtotalItem(i))}</div>
                    <button
                      type="button" className="btn btn-outline-danger btn-sm"
                      aria-label={`Eliminar ${p.nombre} del carrito`}
                      onClick={() => quitar(p.codigo)}
                    >Eliminar</button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="d-flex justify-content-between mt-3">
            <Link to="/" className="btn btn-link px-0">← Seguir comprando</Link>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={vaciar}>Vaciar carrito</button>
          </div>
        </div>

        <div className="col-12 col-lg-4">
          <aside className="lm-panel p-4 lm-sticky" aria-label="Resumen del pedido">
            <h2 className="h5">Resumen</h2>
            <dl className="small mb-2 lm-totales">
              <div><dt>{cantidad} {cantidad === 1 ? 'producto' : 'productos'}</dt><dd>{formatCLP(total)}</dd></div>
              <div><dt>Entrega</dt><dd className="text-muted">Se elige en el pago</dd></div>
            </dl>
            <div className="d-flex justify-content-between align-items-center border-top pt-3">
              <strong>Total</strong>
              <span className="lm-price" data-testid="total-carrito">{formatCLP(total)}</span>
            </div>
            <p className="small text-muted text-end mb-3 mt-1">
              Neto {formatCLP(desglosarIva(total).neto)} + IVA {formatCLP(desglosarIva(total).iva)}
            </p>
            <EnvioGratis subtotal={total} falta={faltaParaDespachoGratis(total, opciones)} meta={opciones.despachoGratisDesde} />
            <button type="button" className="btn btn-primary w-100" onClick={() => navigate('/pago')}>
              Ir a pagar
            </button>
            {!estaAutenticado && (
              <p className="small text-muted mt-2 mb-0 text-center">Te pediremos iniciar sesión para completar la compra.</p>
            )}
            <div className="mt-3">
              <Alert variant="info">
                <small>Los precios incluyen IVA. Puedes retirar gratis en tienda o pedir despacho a domicilio.</small>
              </Alert>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

/** Barra de progreso hacia el despacho gratis. */
function EnvioGratis({ subtotal, falta, meta }: { subtotal: number; falta: number; meta: number }) {
  const avance = Math.min(100, Math.round((subtotal / meta) * 100));
  return (
    <div className="mb-3" data-testid="envio-gratis">
      <small className={falta === 0 ? 'text-success fw-semibold' : 'text-muted'}>
        {falta === 0 ? '🚚 ¡Tienes despacho gratis!' : `Te faltan ${formatCLP(falta)} para despacho gratis.`}
      </small>
      <div className="progress mt-1" style={{ height: 6 }} role="progressbar" aria-label="Avance hacia despacho gratis"
        aria-valuenow={avance} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-bar bg-success" style={{ width: `${avance}%` }} />
      </div>
    </div>
  );
}
