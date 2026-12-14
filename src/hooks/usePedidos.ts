import { useCallback, useEffect, useState } from 'react';
import { pedidoService } from '../services/pedidoService';
import type { EstadoPedido, Pago, Pedido } from '../types/cart';

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');

/** Un pedido con sus pagos (detalle del cliente o del ADMIN). */
export function usePedido(id: number | undefined) {
  const [pedido, setPedido] = useState<Pedido | undefined>();
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    if (!id || !Number.isFinite(id)) {
      setLoading(false);
      return;
    }
    try {
      const [p, ps] = await Promise.all([pedidoService.obtener(id), pedidoService.pagosDe(id)]);
      setPedido(p);
      setPagos(ps);
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  return { pedido, pagos, loading, error, recargar };
}

/** Lista de pedidos (CLIENTE: los suyos; ADMIN: todos) con sus pagos. */
export function usePedidos(estado?: EstadoPedido, conPagos = false) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [lista, ps] = await Promise.all([
        pedidoService.listar(estado),
        conPagos ? pedidoService.listarPagos() : Promise.resolve([] as Pago[]),
      ]);
      setPedidos(lista);
      setPagos(ps);
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setLoading(false);
    }
  }, [estado, conPagos]);

  useEffect(() => {
    setLoading(true);
    void recargar();
  }, [recargar]);

  return { pedidos, pagos, loading, error, recargar };
}
