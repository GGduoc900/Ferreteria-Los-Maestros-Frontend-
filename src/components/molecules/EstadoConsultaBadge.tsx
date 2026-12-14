import type { EstadoConsulta, EstadoEnvio } from '../../types/mensaje';
import { Badge } from '../atoms/Badge';

const CONSULTA: Record<EstadoConsulta, { texto: string; variante: 'success' | 'warning' | 'secondary' | 'primary' }> = {
  RECIBIDA: { texto: 'Nuevo', variante: 'warning' },
  LEIDA: { texto: 'Leído', variante: 'secondary' },
  RESPONDIDA: { texto: 'Respondido', variante: 'success' },
  ARCHIVADA: { texto: 'Archivado', variante: 'secondary' },
};

const ENVIO: Record<EstadoEnvio, { texto: string; variante: 'success' | 'warning' | 'danger' }> = {
  ENVIADA: { texto: 'Correo enviado', variante: 'success' },
  SIMULADA: { texto: 'Correo simulado', variante: 'warning' },
  FALLIDA: { texto: 'Envío fallido', variante: 'danger' },
};

export function EstadoConsultaBadge({ estado }: { estado: EstadoConsulta }) {
  const e = CONSULTA[estado];
  return <Badge variant={e?.variante ?? 'secondary'}>{e?.texto ?? estado}</Badge>;
}

export function EstadoEnvioBadge({ estado }: { estado: EstadoEnvio }) {
  const e = ENVIO[estado];
  return <Badge variant={e?.variante ?? 'secondary'}>{e?.texto ?? estado}</Badge>;
}
