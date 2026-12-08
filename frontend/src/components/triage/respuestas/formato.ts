import { PreguntaRespuesta, TipoPregunta } from '@/types'

// Mejora 1: la respuesta se sigue guardando como texto ("Sí", "7/10", "Fiebre, Mareos",
// "Sí — desde ayer"). Mismos valores que el backend (constants/index.ts).
export const RESPUESTA_NO_SE        = 'No estoy seguro/a'
export const SEPARADOR_DETALLE      = ' — '
export const SEPARADOR_OPCIONES     = ', '
export const ESCALA_MAXIMA          = 10
export const MAX_LONGITUD_RESPUESTA = 500
export const MAX_LONGITUD_DETALLE   = 200 // deja lugar para las opciones dentro de las 500

const OPCIONES_SI_NO = ['Sí', 'No']

/** Lo que el paciente eligió o escribió en una pregunta */
export interface ValorRespuesta {
  seleccion: string[] // opciones elegidas ("7/10" en la escala); vacío en texto libre
  texto:     string   // la respuesta libre, o el detalle opcional de una pregunta con opciones
}

export const RESPUESTA_VACIA: ValorRespuesta = { seleccion: [], texto: '' }

export function esCerrada(tipo: TipoPregunta): boolean {
  return tipo !== 'texto'
}

/** Opciones que se muestran como botones (sin "No estoy seguro/a", que se agrega aparte) */
export function opcionesDe(pregunta: Pick<PreguntaRespuesta, 'tipo' | 'opciones'>): string[] {
  if (pregunta.tipo === 'escala') {
    return Array.from({ length: ESCALA_MAXIMA }, (_, i) => `${i + 1}/${ESCALA_MAXIMA}`)
  }
  if (pregunta.tipo === 'si_no') return pregunta.opciones ?? OPCIONES_SI_NO
  return pregunta.opciones ?? []
}

/** Texto que se envía y se guarda. '' si todavía no respondió. */
export function armarRespuesta(
  pregunta: Pick<PreguntaRespuesta, 'tipo' | 'opciones'>,
  valor: ValorRespuesta,
): string {
  const texto = valor.texto.trim()
  if (!esCerrada(pregunta.tipo)) return texto
  if (valor.seleccion.length === 0) return ''

  const base = valor.seleccion.includes(RESPUESTA_NO_SE)
    ? RESPUESTA_NO_SE
    : opcionesDe(pregunta) // en el orden de las opciones, no en el orden en que se tocaron
        .filter((o) => valor.seleccion.includes(o))
        .join(SEPARADOR_OPCIONES)
  if (!base) return ''
  // Con muchas opciones largas el detalle se recorta para no pasar el límite del backend
  const detalle = texto.slice(0, MAX_LONGITUD_RESPUESTA - base.length - SEPARADOR_DETALLE.length).trim()
  return detalle ? `${base}${SEPARADOR_DETALLE}${detalle}` : base
}

/** Lo contrario de armarRespuesta: para editar una respuesta ya enviada (HU-053) */
export function leerRespuesta(
  pregunta: Pick<PreguntaRespuesta, 'tipo' | 'opciones'>,
  respuesta: string,
): ValorRespuesta {
  if (!esCerrada(pregunta.tipo)) return { seleccion: [], texto: respuesta }

  const [elegido, ...detalle] = respuesta.split(SEPARADOR_DETALLE)
  const texto = detalle.join(SEPARADOR_DETALLE)
  if (elegido === RESPUESTA_NO_SE) return { seleccion: [RESPUESTA_NO_SE], texto }

  const opciones = opcionesDe(pregunta)
  const partes = pregunta.tipo === 'opcion_multiple' ? elegido.split(SEPARADOR_OPCIONES) : [elegido]
  return { seleccion: partes.filter((p) => opciones.includes(p)), texto }
}
