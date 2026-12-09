import apiClient from '@/lib/apiClient'
import { ApiResponse, Medico, BloqueHorario, NivelUrgencia } from '@/types'

// ── Tipos ─────────────────────────────────────────────────────────────────────

/** Mejora 2: cuánto le falta al médico para completar su perfil */
export interface CompletitudPerfil {
  porcentaje: number
  pendientes: string[]
}

/** Lo que devuelve GET /medicos/perfil: el médico con su especialidad y centro de salud */
export interface PerfilMedico extends Medico {
  usuario:      { nombre: string }
  especialidad: NonNullable<Medico['especialidad']>
  centro_salud: NonNullable<Medico['centro_salud']>
  completitud?: CompletitudPerfil // Mejora 2 (solo en el perfil propio)
}

/** HU-041 + Mejora 2: lo que el médico puede editar de su perfil (la especialidad no) */
export interface CambiosPerfilMedico {
  descripcion_profesional?: string
  telefono_contacto?:       string
  formacion?:               string | null
  anios_experiencia?:       number | null
  idiomas?:                 string[]
  areas_atencion?:          string[]
}

/** HU-061: lo que devuelve GET /medicos/estadisticas */
export interface EstadisticasMedico {
  total:       number         // veces sugerido en el período
  desde:       string | null  // 'AAAA-MM-DD'
  hasta:       string | null
  mesActual:   number
  mesAnterior: number
  // Mejora 2
  porSemana:     { desde: string; total: number }[] // últimas 8 semanas, de la más antigua a la actual
  porUrgencia:   Record<NivelUrgencia, number>
  primeraOpcion: number                             // veces que fue el primero sugerido
  conAfinidad:   { cantidad: number; porcentaje: number; areas: { area: string; cantidad: number }[] }
}

// ── Servicio ──────────────────────────────────────────────────────────────────

export const medicoPanelService = {
  /** HU-040: perfil del médico que inició sesión */
  obtenerPerfil(): Promise<PerfilMedico> {
    return apiClient
      .get<ApiResponse<PerfilMedico>>('/medicos/perfil')
      .then((res) => res.data.data)
  },

  /** HU-041 */
  actualizarPerfil(cambios: CambiosPerfilMedico): Promise<PerfilMedico> {
    return apiClient
      .patch<ApiResponse<PerfilMedico>>('/medicos/perfil', cambios)
      .then((res) => res.data.data)
  },

  /** HU-042 / Mejora 2: false = "En pausa" (aparece al final de las sugerencias, con su estado) */
  cambiarDisponibilidad(disponible: boolean): Promise<PerfilMedico> {
    return apiClient
      .patch<ApiResponse<PerfilMedico>>('/medicos/disponibilidad', { disponible })
      .then((res) => res.data.data)
  },

  /** Mejora 2: el horario semanal vigente (el perfil también lo trae en `horarios`) */
  obtenerHorarios(): Promise<BloqueHorario[]> {
    return apiClient
      .get<ApiResponse<BloqueHorario[]>>('/medicos/perfil/horarios')
      .then((res) => res.data.data)
  },

  /** Mejora 2: reemplaza el horario semanal y devuelve el perfil actualizado */
  guardarHorarios(bloques: BloqueHorario[]): Promise<PerfilMedico> {
    return apiClient
      .put<ApiResponse<PerfilMedico>>('/medicos/perfil/horarios', { bloques })
      .then((res) => res.data.data)
  },

  /** HU-061: sin fechas, el backend usa el último mes */
  obtenerEstadisticas(periodo: { desde?: string; hasta?: string } = {}): Promise<EstadisticasMedico> {
    const params = Object.fromEntries(Object.entries(periodo).filter(([, valor]) => valor))
    return apiClient
      .get<ApiResponse<EstadisticasMedico>>('/medicos/estadisticas', { params })
      .then((res) => res.data.data)
  },

  /** HU-060: la foto ya recortada, como data URL JPEG */
  actualizarFoto(imagen: string): Promise<PerfilMedico> {
    return apiClient
      .patch<ApiResponse<PerfilMedico>>('/medicos/perfil/foto', { imagen })
      .then((res) => res.data.data)
  },

  eliminarFoto(): Promise<PerfilMedico> {
    return apiClient
      .delete<ApiResponse<PerfilMedico>>('/medicos/perfil/foto')
      .then((res) => res.data.data)
  },

  /** HU-059: detalle público de un médico sugerido (no requiere sesión) */
  obtenerDetalle(idMedico: number): Promise<PerfilMedico> {
    return apiClient
      .get<ApiResponse<PerfilMedico>>(`/medicos/${idMedico}`)
      .then((res) => res.data.data)
  },
}
