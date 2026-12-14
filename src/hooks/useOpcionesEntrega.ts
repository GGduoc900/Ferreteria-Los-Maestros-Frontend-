import { useEffect, useState } from 'react';
import { ENTREGA_POR_DEFECTO } from '../data/pagos';
import { pedidoService } from '../services/pedidoService';
import type { OpcionesEntrega } from '../types/cart';

/**
 * Reglas de despacho vigentes (GET /ventas/opciones-entrega, público).
 * Mientras cargan, o si ventas no responde, se usan los valores por defecto: el costo final
 * siempre lo calcula el backend al crear el pedido.
 */
export function useOpcionesEntrega(): OpcionesEntrega {
  const [opciones, setOpciones] = useState<OpcionesEntrega>(ENTREGA_POR_DEFECTO);
  useEffect(() => {
    let activo = true;
    pedidoService
      .opcionesEntrega()
      .then((o) => activo && o && setOpciones(o))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);
  return opciones;
}
