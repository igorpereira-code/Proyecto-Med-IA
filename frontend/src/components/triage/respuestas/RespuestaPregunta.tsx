'use client'

import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { PreguntaRespuesta } from '@/types'
import {
  ValorRespuesta,
  RESPUESTA_NO_SE,
  ESCALA_MAXIMA,
  MAX_LONGITUD_RESPUESTA,
  MAX_LONGITUD_DETALLE,
  esCerrada,
  opcionesDe,
} from './formato'

interface RespuestaPreguntaProps {
  pregunta:   Pick<PreguntaRespuesta, 'tipo' | 'opciones'>
  valor:      ValorRespuesta
  onChange:   (valor: ValorRespuesta) => void
  disabled?:  boolean
  idEtiqueta: string // id del texto de la pregunta: los lectores de pantalla lo leen con el control
}

interface BotonOpcionProps {
  texto:        string
  seleccionada: boolean
  onClick:      () => void
  disabled?:    boolean
  conCheck?:    boolean // opción múltiple: muestra que se pueden marcar varias
  secundaria?:  boolean // "No estoy seguro/a"
  className?:   string
  ariaLabel?:   string
}

function BotonOpcion({
  texto,
  seleccionada,
  onClick,
  disabled,
  conCheck,
  secundaria,
  className = 'rounded-full px-4',
  ariaLabel,
}: BotonOpcionProps) {
  const estilo = seleccionada
    ? 'bg-primary border-primary text-white'
    : secundaria
      ? 'bg-white border-dashed border-gray-300 text-gray-500 hover:border-primary hover:text-primary'
      : 'bg-white border-gray-300 text-gray-700 hover:border-primary hover:text-primary'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={seleccionada}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 border py-2 text-sm font-medium transition-colors
                  focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1
                  disabled:opacity-50 disabled:cursor-not-allowed ${estilo} ${className}`}
    >
      {conCheck && seleccionada && <Check className="w-4 h-4" />}
      {texto}
    </button>
  )
}

/** Mejora 1: el control que corresponde a cómo se responde la pregunta */
export default function RespuestaPregunta({
  pregunta,
  valor,
  onChange,
  disabled,
  idEtiqueta,
}: RespuestaPreguntaProps) {
  const [conDetalle, setConDetalle] = useState(valor.texto.length > 0)
  const [enfocarDetalle, setEnfocarDetalle] = useState(false) // solo cuando el paciente lo abre

  // Texto libre: igual que antes de la mejora
  if (!esCerrada(pregunta.tipo)) {
    return (
      <input
        type="text"
        value={valor.texto}
        onChange={(e) => onChange({ seleccion: [], texto: e.target.value })}
        disabled={disabled}
        maxLength={MAX_LONGITUD_RESPUESTA}
        aria-labelledby={idEtiqueta}
        placeholder="Tu respuesta..."
        className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm
                   focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent
                   disabled:bg-gray-50 disabled:text-gray-400"
      />
    )
  }

  const multiple = pregunta.tipo === 'opcion_multiple'
  const escala   = pregunta.tipo === 'escala'
  const opciones = opcionesDe(pregunta)
  const noSabe   = valor.seleccion.includes(RESPUESTA_NO_SE)

  // "No estoy seguro/a" excluye a las demás; en opción múltiple, tocar de nuevo desmarca
  function elegir(opcion: string) {
    let seleccion: string[]
    if (!multiple || opcion === RESPUESTA_NO_SE) {
      seleccion = [opcion]
    } else {
      const marcadas = valor.seleccion.filter((o) => o !== RESPUESTA_NO_SE)
      seleccion = marcadas.includes(opcion)
        ? marcadas.filter((o) => o !== opcion)
        : [...marcadas, opcion]
    }
    onChange({ ...valor, seleccion })
  }

  const botonNoSe = (
    <BotonOpcion
      texto={RESPUESTA_NO_SE}
      seleccionada={noSabe}
      onClick={() => elegir(RESPUESTA_NO_SE)}
      disabled={disabled}
      secundaria
    />
  )

  return (
    <div className="space-y-3">
      {escala ? (
        <div>
          <div role="group" aria-labelledby={idEtiqueta} className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {opciones.map((opcion, i) => (
              <BotonOpcion
                key={opcion}
                texto={String(i + 1)}
                ariaLabel={`${i + 1} de ${ESCALA_MAXIMA}`}
                seleccionada={valor.seleccion.includes(opcion)}
                onClick={() => elegir(opcion)}
                disabled={disabled}
                className="rounded-lg px-0"
              />
            ))}
          </div>
          <div className="flex justify-between text-xs text-gray-400 mt-1.5" aria-hidden="true">
            <span>1 · Leve</span>
            <span>{ESCALA_MAXIMA} · Muy fuerte</span>
          </div>
        </div>
      ) : (
        <div role="group" aria-labelledby={idEtiqueta} className="flex flex-wrap gap-2">
          {opciones.map((opcion) => (
            <BotonOpcion
              key={opcion}
              texto={opcion}
              seleccionada={valor.seleccion.includes(opcion)}
              onClick={() => elegir(opcion)}
              disabled={disabled}
              conCheck={multiple}
              className={pregunta.tipo === 'si_no' ? 'rounded-full px-4 min-w-[5.5rem]' : undefined}
            />
          ))}
          {botonNoSe}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {escala && botonNoSe}
        {!conDetalle && (
          <button
            type="button"
            onClick={() => {
              setConDetalle(true)
              setEnfocarDetalle(true)
            }}
            disabled={disabled}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline
                       disabled:opacity-40 disabled:no-underline"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar un detalle
          </button>
        )}
      </div>

      {conDetalle && (
        <input
          type="text"
          value={valor.texto}
          onChange={(e) => onChange({ ...valor, texto: e.target.value })}
          disabled={disabled}
          maxLength={MAX_LONGITUD_DETALLE}
          autoFocus={enfocarDetalle}
          aria-label="Detalle opcional de tu respuesta"
          placeholder="Detalle opcional (por ejemplo: desde anoche)"
          className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm
                     focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent
                     disabled:bg-gray-50 disabled:text-gray-400"
        />
      )}
    </div>
  )
}
