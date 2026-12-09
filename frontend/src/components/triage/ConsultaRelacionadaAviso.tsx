"use client";

import Link from "next/link";
import { History, ArrowRight } from "lucide-react";
import { Consulta } from "@/types";
import { URGENCIA_LABEL } from "@/components/admin/BadgesConsulta";

// ─── Aviso de consulta relacionada en el resultado del triage (Mejora 3) ─────
// Si la IA relacionó esta consulta con una anterior del paciente, se lo cuenta
// y le deja abrir la anterior en su historial.

function fechaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString("es-BO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

interface ConsultaRelacionadaAvisoProps {
  consulta: Pick<Consulta, "consulta_relacionada" | "explicacion_relacion">;
}

export default function ConsultaRelacionadaAviso({
  consulta,
}: ConsultaRelacionadaAvisoProps) {
  const anterior = consulta.consulta_relacionada;
  // Anónimos, consultas sin relación o una anterior que el paciente ocultó: no se muestra nada
  if (!anterior) return null;

  const datos = [
    anterior.especialidad_sugerida?.nombre,
    anterior.nivel_urgencia
      ? `urgencia ${URGENCIA_LABEL[anterior.nivel_urgencia].toLowerCase()}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      role="note"
      className="flex items-start gap-3 bg-sky-50 border border-sky-200 rounded-xl p-4"
    >
      <History className="w-5 h-5 text-sky-600 flex-shrink-0 mt-0.5" />
      <div className="text-sm text-sky-900 space-y-1">
        <p className="font-semibold">
          Esta consulta parece relacionada con la del{" "}
          {fechaLarga(anterior.fecha_consulta)}
          {datos && (
            <span className="font-normal text-sky-700"> ({datos})</span>
          )}
        </p>
        {consulta.explicacion_relacion && (
          <p>{consulta.explicacion_relacion}</p>
        )}
        <p className="text-xs text-sky-700">
          Si los síntomas se repiten, cuéntaselo al médico que te atienda.
        </p>
        <Link
          href={`/historial?consulta=${anterior.id_consulta}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver la consulta anterior <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
