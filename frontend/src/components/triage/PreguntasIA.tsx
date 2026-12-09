'use client'

import { useState } from 'react'
import { RondaPreguntas } from '@/types'
import { Bot, ChevronRight } from 'lucide-react'
import ResumenEntendido from './ResumenEntendido'
import RespuestaPregunta from './respuestas/RespuestaPregunta'
import {
  ValorRespuesta,
  RESPUESTA_VACIA,
  RESPUESTA_NO_SE,
  armarRespuesta,
  esCerrada,
} from './respuestas/formato'

const MAX_RONDAS = 3 // mismo límite que el backend (MAX_TRIAGE_ROUNDS)

interface PreguntasIAProps {
  descripcionOriginal: string
  resumen?:            string | null // HU-055
  ronda:               RondaPreguntas
  numeroRonda:         number
  cargando:            boolean
  onResponder:         (respuestas: { id_pr: number; respuesta: string }[]) => void
}

export default function PreguntasIA({
  descripcionOriginal,
  resumen,
  ronda,
  numeroRonda,
  cargando,
  onResponder,
}: PreguntasIAProps) {
  const [respuestas, setRespuestas] = useState<Record<number, ValorRespuesta>>({})

  const preguntas = ronda.preguntas.slice().sort((a, b) => a.orden - b.orden)
  // Mejora 1: cada respuesta se arma como texto según el tipo de la pregunta
  const textos = preguntas.map((p) => armarRespuesta(p, respuestas[p.id_pr] ?? RESPUESTA_VACIA))
  const respondidas = textos.filter((t) => t.length > 0).length
  const todasRespondidas = respondidas === preguntas.length
  const hayOpciones = preguntas.some((p) => esCerrada(p.tipo))

  function actualizarRespuesta(idPr: number, valor: ValorRespuesta) {
    setRespuestas((prev) => ({ ...prev, [idPr]: valor }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!todasRespondidas || cargando) return

    const respuestasFormateadas = preguntas.map((p, i) => ({
      id_pr:     p.id_pr,
      respuesta: textos[i],
    }))

    onResponder(respuestasFormateadas)
  }

  return (
    <div className="space-y-6">
      {/* Burbuja con síntomas originales */}
      <div className="bg-gray-100 rounded-xl p-4">
        <p className="text-xs font-medium text-gray-500 mb-1">Describiste:</p>
        <p className="text-sm text-gray-700 italic">"{descripcionOriginal}"</p>
      </div>

      <ResumenEntendido resumen={resumen} />

      {/* Respuesta de la IA */}
      <div className="flex gap-3">
        <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div className="bg-primary-100 rounded-xl rounded-tl-none p-4 flex-1">
          <p className="text-sm font-medium text-primary mb-1">Med-IA</p>
          <p className="text-sm text-gray-700">
            Ronda {numeroRonda} — Necesito un poco más de información para orientarte mejor:
          </p>
          {hayOpciones && (
            <p className="text-xs text-gray-500 mt-1">
              Toca la opción que corresponda. Si no sabes, elige &quot;{RESPUESTA_NO_SE}&quot;.
            </p>
          )}
        </div>
      </div>

      {/* Progreso: cuánto falta en esta ronda y cuántas rondas puede haber */}
      <div>
        <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
          <span>
            Respondiste {respondidas} de {preguntas.length}
          </span>
          <span>
            Ronda {numeroRonda} de {MAX_RONDAS} como máximo
          </span>
        </div>
        <div
          className="h-1.5 rounded-full bg-gray-100 overflow-hidden"
          role="progressbar"
          aria-label="Preguntas respondidas"
          aria-valuemin={0}
          aria-valuemax={preguntas.length}
          aria-valuenow={respondidas}
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${preguntas.length ? (respondidas / preguntas.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* Formulario de preguntas */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {preguntas.map((pregunta, index) => (
          <div key={pregunta.id_pr}>
            <p id={`pregunta-${pregunta.id_pr}`} className="text-sm font-medium text-gray-700 mb-2">
              {index + 1}. {pregunta.pregunta}
              {pregunta.tipo === 'opcion_multiple' && (
                <span className="font-normal text-gray-400"> (puedes elegir varias)</span>
              )}
            </p>
            <RespuestaPregunta
              pregunta={pregunta}
              valor={respuestas[pregunta.id_pr] ?? RESPUESTA_VACIA}
              onChange={(valor) => actualizarRespuesta(pregunta.id_pr, valor)}
              disabled={cargando}
              idEtiqueta={`pregunta-${pregunta.id_pr}`}
            />
          </div>
        ))}

        <button
          type="submit"
          disabled={!todasRespondidas || cargando}
          className="w-full flex items-center justify-center gap-2 bg-primary text-white font-medium
                     py-3 px-6 rounded-lg transition-colors
                     hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {cargando ? (
            <>
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Procesando respuestas...
            </>
          ) : (
            <>
              Continuar
              <ChevronRight className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </div>
  )
}
