import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import type { Product } from '../../types/product';
import { maxCantidad } from '../../utils/cart';

interface ComprarAhoraButtonProps {
  product: Product;
  /** Unidades a comprar (por defecto 1). */
  cantidad?: number;
  className?: string;
}

/**
 * "Comprar ahora": deja el producto en el carrito (si aún no está) y lleva directo al pago.
 * Si no hay sesión, la ruta protegida /pago pide iniciar sesión y luego vuelve al pago.
 */
export function ComprarAhoraButton({ product, cantidad = 1, className = 'btn btn-outline-primary btn-sm' }: ComprarAhoraButtonProps) {
  const { agregar, enCarrito } = useCart();
  const navigate = useNavigate();
  const max = maxCantidad(product);
  if (max === 0) return null;

  const comprar = () => {
    const actual = enCarrito(product.codigo);
    // Si ya está en el carrito no se duplica: solo se completa hasta la cantidad pedida
    if (actual < cantidad) agregar(product, Math.min(cantidad, max) - actual);
    navigate('/pago');
  };

  return (
    <button type="button" className={className} onClick={comprar} aria-label={`Comprar ahora ${product.nombre}`}>
      ⚡ Comprar ahora
    </button>
  );
}
