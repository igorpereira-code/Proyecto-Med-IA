'use client'

import { Medico, EstadoAtencion as Estado } from '@/types'

// Mejora 2: estado de atención del médico, calculado por el backend con la hora de Bolivia
const ESTILOS: Record<Estado, string> = {
  atiende_ahora: 'bg-green-100 text-green-700',
  atiende_hoy:   'bg-blue-100 text-blue-700',
  proxima:       'bg-gray-100 text-gray-600',
  en_pausa:      'bg-amber-100 text-amber-700',
  sin_horario:   'bg-gray-100 text-gray-500',
}

/** Texto corto para el badge: "Atiende ahora", "Hoy desde las 15:00", "Próxima: lunes 08:00" */
function textoCorto(estado: Estado, texto: string): string {
  if (estado === 'atiende_ahora') return 'Atiende ahora'
  if (estado === 'sin_horario')   return 'Sin horario'
  return texto.replace('Próxima atención:', 'Próxima:')
}

export default function EstadoAtencion({ medico, className = '' }: { medico: Medico; className?: string }) {
  // Sin estado calculado (respuesta anterior a la Mejora 2): el badge de siempre
  if (!medico.atencion) {
    return (
      <span className={`text-xs font-medium px-2 py-1 rounded-full ${
        medico.disponible ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
      } ${className}`}>
        {medico.disponible ? 'Disponible' : 'No disponible'}
      </span>
    )
  }

  const { estado, texto } = medico.atencion
  return (
    <span title={texto} className={`text-xs font-medium px-2 py-1 rounded-full ${ESTILOS[estado]} ${className}`}>
      {textoCorto(estado, texto)}
    </span>
  )
}
