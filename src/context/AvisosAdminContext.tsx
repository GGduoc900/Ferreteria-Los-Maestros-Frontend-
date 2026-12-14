import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { mensajeService } from '../services/mensajeService';
import { pedidoService } from '../services/pedidoService';
import { useAuth } from './AuthContext';

export interface AvisosAdmin {
  /** Consultas del formulario sin leer. */
  mensajesSinLeer: number;
  /** Pedidos pagados que la tienda debe preparar / despachar / entregar. */
  pedidosPorAtender: number;
  /** Transferencias o pagos en tienda esperando confirmación. */
  pagosPorConfirmar: number;
  /** false = los correos se simulan (SMTP sin configurar). null = desconocido. */
  correoReal: boolean | null;
}

interface AvisosContextValue extends AvisosAdmin {
  total: number;
  refrescar: () => void;
}

const VACIO: AvisosAdmin = { mensajesSinLeer: 0, pedidosPorAtender: 0, pagosPorConfirmar: 0, correoReal: null };
const AvisosContext = createContext<AvisosContextValue>({ ...VACIO, total: 0, refrescar: () => undefined });

const INTERVALO_MS = 60_000;

/**
 * Contadores para el ADMIN (insignias del menú y de las pestañas de administración).
 * Solo consulta con sesión ADMIN; se actualiza cada minuto y cuando una página llama a refrescar().
 * Si un microservicio no responde, su contador queda en 0 (no bloquea la navegación).
 */
export function AvisosAdminProvider({ children }: { children: ReactNode }) {
  const { tieneRol, token } = useAuth();
  const esAdmin = tieneRol('ADMIN');
  const [avisos, setAvisos] = useState<AvisosAdmin>(VACIO);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!esAdmin) {
      setAvisos(VACIO);
      return;
    }
    let activo = true;
    const cargar = async () => {
      const [m, p, pagos] = await Promise.allSettled([
        mensajeService.resumen(),
        pedidoService.resumen(),
        pedidoService.listarPagos(),
      ]);
      if (!activo) return;
      setAvisos({
        mensajesSinLeer: m.status === 'fulfilled' ? m.value.sinLeer : 0,
        correoReal: m.status === 'fulfilled' ? m.value.correoReal : null,
        pedidosPorAtender: p.status === 'fulfilled' ? p.value.porAtender : 0,
        pagosPorConfirmar: pagos.status === 'fulfilled' ? pagos.value.filter((x) => x.estado === 'PENDIENTE').length : 0,
      });
    };
    void cargar();
    const id = window.setInterval(() => void cargar(), INTERVALO_MS);
    return () => {
      activo = false;
      window.clearInterval(id);
    };
  }, [esAdmin, token, version]);

  const refrescar = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo<AvisosContextValue>(
    () => ({ ...avisos, total: avisos.mensajesSinLeer + avisos.pedidosPorAtender + avisos.pagosPorConfirmar, refrescar }),
    [avisos, refrescar],
  );
  return <AvisosContext.Provider value={value}>{children}</AvisosContext.Provider>;
}

export const useAvisosAdmin = (): AvisosContextValue => useContext(AvisosContext);
