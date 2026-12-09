"use client";

import { Consulta } from "@/types";
import MedicoCard from "./MedicoCard";
import { Clock } from "lucide-react";

interface MedicosSugeridosProps {
  medicos: NonNullable<Consulta["medicos_sugeridos"]>;
  especialidad?: string;
}

type Sugerido = MedicosSugeridosProps["medicos"][number];

/**
 * Mejora 2: si nadie atiende en este momento, a quién conviene ir y cuándo.
 * La lista ya viene ordenada por el backend (urgencia, horario y afinidad).
 */
function avisoSinAtencionAhora(medicos: Sugerido[]): string | null {
  if (medicos.length === 0) return null;

  // Respuestas sin el estado calculado: el aviso de antes (HU-058 CA-2)
  if (medicos.some(({ medico }) => !medico.atencion)) {
    return medicos.every(({ medico }) => !medico.disponible)
      ? "Ningún médico está disponible ahora; intenta más tarde."
      : null;
  }
  if (medicos.some(({ medico }) => medico.atencion?.estado === "atiende_ahora"))
    return null;

  const proximo = medicos
    .filter(({ medico }) => medico.atencion?.minutosHasta != null)
    .sort(
      (a, b) =>
        (a.medico.atencion?.minutosHasta ?? 0) -
        (b.medico.atencion?.minutosHasta ?? 0),
    )[0]?.medico;
  if (!proximo?.atencion) {
    // Todos están en pausa o sin horario: no hay a quién señalar como el próximo
    const todosEnPausa = medicos.every(
      ({ medico }) => medico.atencion?.estado === "en_pausa",
    );
    return todosEnPausa
      ? "Por ahora estos médicos están en pausa (vacaciones o licencia). Comunícate con el centro de salud antes de ir."
      : "Por ahora ninguno de estos médicos tiene un horario de atención activo. Comunícate con el centro de salud antes de ir.";
  }

  const cuando = proximo.atencion.texto
    .replace("Próxima atención: ", "")
    .replace(/^Hoy/, "hoy");
  return `Nadie atiende en este momento. El próximo en atender es ${proximo.usuario?.nombre ?? "un médico de la lista"}: ${cuando}.`;
}

/** HU-058: médicos de la especialidad sugerida, en el orden que decidió el backend */
export default function MedicosSugeridos({
  medicos,
  especialidad,
}: MedicosSugeridosProps) {
  const aviso = avisoSinAtencionAhora(medicos);

  return (
    <div>
      <p className="font-semibold text-gray-900 mb-3">
        Médicos{especialidad ? ` de ${especialidad}` : ""}
      </p>
      {aviso && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3"
        >
          <Clock className="w-4 h-4 flex-shrink-0" />
          {aviso}
        </p>
      )}
      {medicos.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {medicos.map(({ medico, areas_coincidentes }) => (
            <MedicoCard
              key={medico.id_medico}
              medico={medico}
              areasCoincidentes={areas_coincidentes}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4 text-center">
          No hay médicos disponibles en esta especialidad en este momento. Te
          recomendamos contactar directamente a un centro de salud.
        </p>
      )}
    </div>
  );
}
