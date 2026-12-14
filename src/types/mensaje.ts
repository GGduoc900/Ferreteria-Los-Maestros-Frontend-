/** Estados de una consulta del formulario de contacto (microservicio de notificaciones). */
export type EstadoConsulta = 'RECIBIDA' | 'LEIDA' | 'RESPONDIDA' | 'ARCHIVADA';

/** Resultado del envío de un correo. SIMULADA = SMTP sin configurar (no salió a internet). */
export type EstadoEnvio = 'ENVIADA' | 'SIMULADA' | 'FALLIDA';

export interface Consulta {
  id: number;
  nombre: string;
  correo?: string;
  telefono?: string;
  asunto: string;
  mensaje: string;
  estado: EstadoConsulta;
  fecha: string;
  fechaActualizacion?: string;
  totalRespuestas: number;
  ultimaRespuesta?: string;
}

export interface RespuestaConsulta {
  id: number;
  idConsulta: number;
  para: string;
  asunto: string;
  mensaje: string;
  autorCorreo?: string;
  autorNombre?: string;
  estadoEnvio: EstadoEnvio;
  errorEnvio?: string;
  fecha: string;
}

export interface ConsultaDetalle {
  consulta: Consulta;
  respuestas: RespuestaConsulta[];
}

export interface ResumenBandeja {
  total: number;
  sinLeer: number;
  leidas: number;
  respondidas: number;
  archivadas: number;
  /** false = los correos se simulan (SMTP sin configurar en notificaciones). */
  correoReal: boolean;
}

export interface NuevaRespuesta {
  asunto?: string;
  mensaje: string;
  citarOriginal?: boolean;
}

/** Filtro de la bandeja. '' = bandeja de entrada (todo menos archivadas). */
export type FiltroBandeja = '' | EstadoConsulta | 'TODAS';
