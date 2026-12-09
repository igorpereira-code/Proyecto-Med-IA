'use client'

import { useState } from 'react'
import { Medico } from '@/types'
import { Phone, MapPin, User, ChevronRight, Sparkles } from 'lucide-react'
import MedicoDetalleModal from './MedicoDetalleModal'
import EstadoAtencion from './EstadoAtencion'
import AvatarMedico from '@/components/ui/AvatarMedico'

interface MedicoCardProps {
  medico: Medico
  /** Mejora 2: áreas del médico que coinciden con los síntomas de la consulta */
  areasCoincidentes?: string[]
  /** Vista previa del panel del médico: la tarjeta no abre el detalle */
  vistaPrevia?: boolean
}

export default function MedicoCard({ medico, areasCoincidentes = [], vistaPrevia = false }: MedicoCardProps) {
  const [verDetalle, setVerDetalle] = useState(false)

  const nombre      = medico.usuario?.nombre ?? 'Médico disponible'
  const especialidad = medico.especialidad?.nombre ?? ''
  const centro      = medico.centro_salud?.nombre ?? ''
  const direccion   = medico.centro_salud?.direccion ?? ''
  const experiencia = medico.anios_experiencia
  const idiomas     = medico.idiomas ?? []

  return (
    <>
      {/* Toda la tarjeta abre el detalle del médico (HU-059) */}
      <button
        type="button"
        onClick={() => setVerDetalle(true)}
        aria-haspopup="dialog"
        disabled={vistaPrevia}
        className="w-full text-left bg-white rounded-xl border border-gray-200 p-5 shadow-sm
                   hover:shadow-md hover:border-primary/30 transition-all disabled:cursor-default
                   focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
      >
        {/* Cabecera */}
        {/* Si el nombre es largo, el estado de atención baja a la línea siguiente */}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4">
          <AvatarMedico
            fotoUrl={medico.foto_url}
            nombre={nombre}
            className="w-12 h-12 rounded-full"
            sinFoto={
              <span className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                <User className="w-6 h-6 text-primary" />
              </span>
            }
          />
          <span className="block min-w-0">
            <span className="block font-semibold text-gray-900">{nombre}</span>
            <span className="block text-sm text-primary-600">{especialidad}</span>
          </span>

          {/* Mejora 2: cuándo atiende (antes, solo Disponible / No disponible) */}
          <EstadoAtencion medico={medico} className="ml-auto" />
        </span>

        {/* Mejora 2: experiencia e idiomas */}
        {(experiencia != null || idiomas.length > 0) && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 mb-3 text-xs text-gray-500">
            {experiencia != null && (
              <span>{experiencia} {experiencia === 1 ? 'año' : 'años'} de experiencia</span>
            )}
            {idiomas.length > 0 && <span>{idiomas.join(', ')}</span>}
          </span>
        )}

        {/* Mejora 2: afinidad con los síntomas de la consulta */}
        {areasCoincidentes.length > 0 && (
          <span className="flex items-start gap-1.5 mb-3 text-xs font-medium text-green-700 bg-green-50 rounded-lg px-2.5 py-1.5">
            <Sparkles className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
            <span>Atiende casos como el tuyo: {areasCoincidentes.join(', ')}</span>
          </span>
        )}

        {/* Información de contacto */}
        <span className="block space-y-2 text-sm text-gray-600">
          {medico.telefono_contacto && (
            <span className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <span>{medico.telefono_contacto}</span>
            </span>
          )}
          {(centro || direccion) && (
            <span className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <span>{centro}{direccion ? ` — ${direccion}` : ''}</span>
            </span>
          )}
        </span>

        {!vistaPrevia && (
          <span className="flex items-center justify-end gap-1 mt-4 text-xs font-medium text-primary">
            Ver detalle
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        )}
      </button>

      {verDetalle && (
        <MedicoDetalleModal
          medico={medico}
          areasCoincidentes={areasCoincidentes}
          onCerrar={() => setVerDetalle(false)}
        />
      )}
    </>
  )
}
