'use client'

import { useEffect, useState } from 'react'
import { Medico } from '@/types'
import { medicoPanelService } from '@/services/medicoPanel.service'
import Modal from '@/components/admin/Modal'
import AvatarMedico from '@/components/ui/AvatarMedico'
import EstadoAtencion from './EstadoAtencion'
import { DIAS_SEMANA, ORDEN_SEMANA, bloquesDelDia, diaDeHoyEnBolivia } from '@/lib/horarios'
import {
  User, Phone, MapPin, Building2, FileText, Loader2, AlertTriangle,
  GraduationCap, Languages, ListChecks, CalendarClock,
} from 'lucide-react'

interface MedicoDetalleModalProps {
  /** Datos que ya trae el resultado del triage: se muestran al instante mientras se actualizan */
  medico:   Medico
  /** Mejora 2: áreas que coinciden con los síntomas de la consulta (se resaltan) */
  areasCoincidentes?: string[]
  onCerrar: () => void
}

type EstadoDetalle = 'cargando' | 'listo' | 'no_disponible' | 'error'

function Seccion({ icono: Icono, titulo, children }: {
  icono:    React.ElementType
  titulo:   string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
        <Icono className="w-4 h-4 text-gray-500" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-400 mb-0.5">{titulo}</p>
        <div className="text-sm text-gray-800 break-words">{children}</div>
      </div>
    </div>
  )
}

/** HU-059: información completa del médico sugerido (GET /medicos/:id, público) */
/** Mejora 2: horario semanal de lunes a domingo, con el día de hoy marcado */
function TablaHorario({ medico }: { medico: Medico }) {
  const horarios = medico.horarios ?? []
  const hoy = diaDeHoyEnBolivia()
  return (
    <div className="divide-y divide-gray-100 rounded-xl border border-gray-100 overflow-hidden">
      {ORDEN_SEMANA.map((dia) => {
        const bloques = bloquesDelDia(horarios, dia)
        const esHoy = dia === hoy
        return (
          <div
            key={dia}
            className={`flex items-start justify-between gap-3 px-3 py-2 text-xs ${esHoy ? 'bg-primary-100/60' : ''}`}
          >
            <span className={esHoy ? 'font-semibold text-primary' : 'text-gray-500'}>
              {DIAS_SEMANA[dia]}{esHoy ? ' (hoy)' : ''}
            </span>
            <span className={`text-right ${bloques.length ? 'text-gray-800 font-medium' : 'text-gray-400'}`}>
              {bloques.length
                ? bloques.map((b) => `${b.hora_inicio}–${b.hora_fin}`).join(' y ')
                : 'No atiende'}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function MedicoDetalleModal({ medico: inicial, areasCoincidentes = [], onCerrar }: MedicoDetalleModalProps) {
  const [medico, setMedico] = useState<Medico>(inicial)
  const [estado, setEstado] = useState<EstadoDetalle>('cargando')

  useEffect(() => {
    let vigente = true // evita actualizar el estado si el modal ya se cerró
    medicoPanelService
      .obtenerDetalle(inicial.id_medico)
      .then((detalle) => {
        if (!vigente) return
        setMedico(detalle)
        setEstado('listo')
      })
      .catch((err: { response?: { status?: number } }) => {
        if (!vigente) return
        setEstado(err.response?.status === 404 ? 'no_disponible' : 'error')
      })
    return () => { vigente = false }
  }, [inicial.id_medico])

  const nombre       = medico.usuario?.nombre ?? 'Médico'
  const especialidad = medico.especialidad
  const centro       = medico.centro_salud
  const areas        = medico.areas_atencion ?? []
  const idiomas      = medico.idiomas ?? []
  const coincide     = (area: string) => areasCoincidentes.some((a) => a.toLowerCase() === area.toLowerCase())

  return (
    <Modal
      abierto
      titulo="Detalle del médico"
      subtitulo="Sugerido según tu consulta"
      onCerrar={onCerrar}
      pie={
        <button
          type="button"
          onClick={onCerrar}
          className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700
                     hover:bg-gray-50 transition-colors"
        >
          Cerrar
        </button>
      }
    >
      <div className="space-y-5">
        {/* Cabecera */}
        <div className="flex items-center gap-3">
          <AvatarMedico
            fotoUrl={medico.foto_url}
            nombre={nombre}
            className="w-14 h-14 rounded-full"
            sinFoto={
              <div className="w-14 h-14 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                <User className="w-7 h-7 text-primary" />
              </div>
            }
          />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 break-words">{nombre}</p>
            {especialidad && <p className="text-sm text-primary-600">{especialidad.nombre}</p>}
          </div>
          <EstadoAtencion medico={medico} className="flex-shrink-0 text-right" />
        </div>

        {estado === 'cargando' && (
          <p className="flex items-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Actualizando información…
          </p>
        )}
        {(estado === 'no_disponible' || estado === 'error') && (
          <div role="alert" className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-amber-700">
              {estado === 'no_disponible'
                ? 'Este médico ya no atiende por Med-IA. Te recomendamos elegir otro de la lista.'
                : 'No pudimos actualizar la información. Se muestran los datos del resultado de tu consulta.'}
            </p>
          </div>
        )}

        {medico.descripcion_profesional && (
          <Seccion icono={FileText} titulo="Sobre el médico">
            <p className="text-gray-700 whitespace-pre-line">{medico.descripcion_profesional}</p>
          </Seccion>
        )}

        {/* Mejora 2: perfil profesional */}
        {(medico.formacion || medico.anios_experiencia != null) && (
          <Seccion icono={GraduationCap} titulo="Formación y experiencia">
            {medico.formacion && <p>{medico.formacion}</p>}
            {medico.anios_experiencia != null && (
              <p className="text-gray-500">
                {medico.anios_experiencia} {medico.anios_experiencia === 1 ? 'año' : 'años'} de experiencia
              </p>
            )}
          </Seccion>
        )}

        {idiomas.length > 0 && (
          <Seccion icono={Languages} titulo="Idiomas">
            {idiomas.join(', ')}
          </Seccion>
        )}

        {areas.length > 0 && (
          <Seccion icono={ListChecks} titulo="Áreas de atención">
            <div className="flex flex-wrap gap-1.5 mt-0.5">
              {areas.map((area) => (
                <span
                  key={area}
                  className={`text-xs px-2.5 py-1 rounded-full ${
                    coincide(area) ? 'bg-green-100 text-green-700 font-medium' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {area}
                </span>
              ))}
            </div>
            {areasCoincidentes.length > 0 && (
              <p className="text-xs text-green-700 mt-1.5">En verde, las que coinciden con tu consulta.</p>
            )}
          </Seccion>
        )}

        {medico.horarios && (
          <Seccion icono={CalendarClock} titulo="Horario de atención">
            {medico.atencion && <p className="text-xs text-gray-500 mb-2">{medico.atencion.texto}</p>}
            <TablaHorario medico={medico} />
          </Seccion>
        )}

        {medico.telefono_contacto && (
          <Seccion icono={Phone} titulo="Teléfono de contacto">
            <a href={`tel:${medico.telefono_contacto.replace(/[\s-]/g, '')}`} className="font-medium text-primary hover:underline">
              {medico.telefono_contacto}
            </a>
          </Seccion>
        )}

        {centro && (
          <>
            <Seccion icono={Building2} titulo="Centro de salud">
              <p className="font-medium">{centro.nombre}</p>
              {centro.telefono && (
                <a href={`tel:${centro.telefono.replace(/[\s-]/g, '')}`} className="text-xs text-primary hover:underline">
                  Tel. del centro: {centro.telefono}
                </a>
              )}
            </Seccion>
            <Seccion icono={MapPin} titulo="Dirección">
              {centro.direccion}{centro.zona ? ` — ${centro.zona}` : ''}
            </Seccion>
          </>
        )}

        {especialidad?.descripcion && (
          <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2">
            <span className="font-medium text-gray-600">{especialidad.nombre}:</span> {especialidad.descripcion}
          </p>
        )}
      </div>
    </Modal>
  )
}
