// ─── Enums ────────────────────────────────────────────────────────────────────

export type RolUsuario = "paciente" | "medico" | "administrador";
export type NivelUrgencia = "bajo" | "medio" | "alto" | "emergencia";
export type EstadoConsulta =
  | "en_proceso"
  | "esperando_respuestas"
  | "esperando_confirmacion"
  | "completada"
  | "cancelada";

// ─── Entidades ────────────────────────────────────────────────────────────────

export interface Usuario {
  id_usuario: number;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  activo: boolean;
  verificado: boolean;
}

export interface Especialidad {
  id_especialidad: number;
  nombre: string;
  descripcion: string;
}

export interface CentroSalud {
  nombre: string;
  direccion: string;
  zona: string;
  telefono?: string;
}

/** Mejora 2: un bloque del horario semanal (horas "HH:MM" de Bolivia) */
export interface BloqueHorario {
  dia_semana: number; // 0 = domingo ... 6 = sábado
  hora_inicio: string;
  hora_fin: string;
}

/** Mejora 2: lo calcula el backend al responder, según la hora de Bolivia */
export type EstadoAtencion =
  | "atiende_ahora"
  | "atiende_hoy"
  | "proxima"
  | "en_pausa"
  | "sin_horario";

export interface Medico {
  id_medico: number;
  descripcion_profesional: string;
  telefono_contacto: string;
  foto_url?: string | null; // data URL de la foto (HU-060)
  disponible: boolean; // Mejora 2: false = "En pausa"
  usuario?: { nombre: string };
  especialidad?: Especialidad;
  centro_salud?: CentroSalud;
  // Mejora 2: perfil profesional, horario y estado de atención
  formacion?: string | null;
  anios_experiencia?: number | null;
  idiomas?: string[];
  areas_atencion?: string[];
  horarios?: BloqueHorario[];
  horario_resumen?: string; // "Lun a Vie 08:00–12:00"
  atencion?: {
    estado: EstadoAtencion;
    texto: string;
    minutosHasta: number | null;
  };
}

/** Mejora 1: cómo se responde cada pregunta de seguimiento de la IA */
export type TipoPregunta =
  | "texto"
  | "si_no"
  | "opcion_unica"
  | "opcion_multiple"
  | "escala";

export interface PreguntaRespuesta {
  id_pr: number;
  pregunta: string;
  respuesta: string;
  orden: number;
  tipo: TipoPregunta; // Mejora 1
  opciones: string[] | null; // Mejora 1: solo en las preguntas con opciones
}

export interface RondaPreguntas {
  id_ronda: number;
  id_consulta: number;
  numero_ronda: number;
  preguntas: PreguntaRespuesta[];
}

export interface SintomaExtraido {
  descripcion: string;
  zona_cuerpo: string;
  duracion_estimada: string;
}

/** HU-057: otra especialidad que también podría atender el caso */
export interface EspecialidadAlternativa {
  id_especialidad: number;
  nombre: string;
  correspondencia: "alta" | "media";
}

/** Lo mínimo de una consulta vinculada: la anterior relacionada o una posterior (Mejora 3) */
export interface ConsultaVinculada {
  id_consulta: number;
  fecha_consulta: string;
  nivel_urgencia: NivelUrgencia | null;
  estado: EstadoConsulta;
  especialidad_sugerida: { nombre: string } | null;
  oculta_paciente?: boolean; // el admin ve también las que el paciente ocultó
}

export interface Consulta {
  id_consulta: number;
  descripcion_sintomas: string;
  nivel_urgencia?: NivelUrgencia;
  estado: EstadoConsulta;
  fecha_consulta: string;
  especialidad_sugerida?: Especialidad;
  motivo_derivacion?: string | null; // por qué se sugiere esa especialidad (HU-010 CA-5, HU-029)
  medicos_sugeridos?: { medico: Medico; areas_coincidentes?: string[] }[]; // Mejora 2: afinidad
  rondas?: RondaPreguntas[];
  sintomas_extraidos?: SintomaExtraido[];
  resumen_sintomas?: string | null; // HU-055
  especialidades_alternativas?: EspecialidadAlternativa[] | null; // HU-057
  correoEnviado?: boolean | null; // solo al completarse (HU-070); null = no corresponde enviar
  // Mejora 3: relación con una consulta anterior (solo vienen en el detalle)
  id_consulta_relacionada?: number | null;
  explicacion_relacion?: string | null;
  consulta_relacionada?: ConsultaVinculada | null;
  consultas_posteriores?: ConsultaVinculada[];
}
// ─── Historial del paciente (Mejora 3) ────────────────────────────────────────

/** Filtros del historial tal como viajan en la query; '' = sin filtro */
export interface FiltrosHistorialApi {
  especialidad: string; // id de la especialidad
  urgencia: string;
  estado: string;
  desde: string; // 'AAAA-MM-DD'
  hasta: string;
}

export interface HistorialPaginado {
  consultas: Consulta[];
  total: number;
  pagina: number;
  porPagina: number;
  totalPaginas: number;
}

export interface HistorialExportado {
  consultas: Consulta[];
  total: number;
  truncado: boolean; // hay más de las que entran en el PDF
}

export interface ResumenHistorial {
  totalConsultas: number;
  totalCompletadas: number;
  porEspecialidad: {
    idEspecialidad: number;
    nombre: string;
    cantidad: number;
  }[];
  urgenciasPorMes: { mes: string; urgencias: Record<NivelUrgencia, number> }[]; // mes: 'AAAA-MM'
  ultimaConsulta: {
    id_consulta: number;
    fecha_consulta: string;
    nivel_urgencia: NivelUrgencia | null;
    especialidad: { id_especialidad: number; nombre: string } | null;
  } | null;
  recurrencias: {
    idEspecialidad: number;
    nombre: string;
    cantidad: number;
    dias: number;
  }[];
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface LoginInput {
  correo: string;
  password: string;
}

export interface RegisterInput {
  nombre: string;
  correo: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  usuario: Usuario;
  /** HU-048: el correo fue de una cuenta eliminada; se le da la bienvenida de vuelta */
  deVuelta?: boolean;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}
