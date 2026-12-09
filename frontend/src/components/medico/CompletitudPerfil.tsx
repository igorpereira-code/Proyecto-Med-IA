"use client";

import { UserCheck, Eye } from "lucide-react";
import { PerfilMedico } from "@/services/medicoPanel.service";
import MedicoCard from "@/components/triage/MedicoCard";

/**
 * Mejora 2: cuánto le falta al médico para completar su perfil y cómo lo ve
 * el paciente en el resultado del triage (HU-040).
 */
export default function CompletitudPerfil({
  perfil,
}: {
  perfil: PerfilMedico;
}) {
  const completitud = perfil.completitud ?? { porcentaje: 0, pendientes: [] };
  const completo = completitud.pendientes.length === 0;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-green-100 flex items-center justify-center">
          <UserCheck className="w-4 h-4 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-gray-800">
            Tu perfil para los pacientes
          </h3>
          <p className="text-xs text-gray-400">
            Un perfil completo ayuda al paciente a elegir con información
          </p>
        </div>
        <span className="text-2xl font-bold text-gray-900 tabular-nums flex-shrink-0">
          {completitud.porcentaje} %
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={completitud.porcentaje}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Completitud del perfil"
        className="h-2 rounded-full bg-gray-100 overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all ${completo ? "bg-green-500" : "bg-primary"}`}
          style={{ width: `${completitud.porcentaje}%` }}
        />
      </div>

      {completo ? (
        <p className="text-sm text-green-700">
          Tu perfil está completo. ¡Gracias!
        </p>
      ) : (
        <div>
          <p className="text-xs text-gray-500 mb-2">Te falta completar:</p>
          <div className="flex flex-wrap gap-2">
            {completitud.pendientes.map((pendiente) => (
              <span
                key={pendiente}
                className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200"
              >
                {pendiente}
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="flex items-center gap-1.5 text-xs text-gray-500 mb-2">
          <Eye className="w-3.5 h-3.5" /> Así te ven los pacientes en el
          resultado del triage
        </p>
        <div className="max-w-sm">
          <MedicoCard medico={perfil} vistaPrevia />
        </div>
      </div>
    </div>
  );
}
