"use client";

import {
  AlertTriangle,
  Activity,
  Stethoscope,
  CalendarClock,
  Eye,
} from "lucide-react";
import { NivelUrgencia, ResumenHistorial } from "@/types";

// ─── "Mi resumen" del paciente (Mejora 3) ─────────────────────────────────────

const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

// De la más grave (arriba de la barra) a la más leve (abajo)
const NIVELES: { nivel: NivelUrgencia; texto: string; color: string }[] = [
  { nivel: "emergencia", texto: "Emergencia", color: "bg-urgency-emergencia" },
  { nivel: "alto", texto: "Alta", color: "bg-urgency-alto" },
  { nivel: "medio", texto: "Media", color: "bg-urgency-medio" },
  { nivel: "bajo", texto: "Baja", color: "bg-urgency-bajo" },
];

const ETIQUETA_URGENCIA: Record<NivelUrgencia, string> = {
  emergencia: "urgencia: emergencia",
  alto: "urgencia alta",
  medio: "urgencia media",
  bajo: "urgencia baja",
};

/** 'AAAA-MM' → 'dic' (y el año si es enero, para que se entienda el cambio de año) */
function etiquetaMes(clave: string): string {
  const [anio, mes] = clave.split("-").map(Number);
  return mes === 1 ? `${MESES[0]} ${String(anio).slice(2)}` : MESES[mes - 1];
}

function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString("es-BO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

interface ResumenSaludProps {
  resumen: ResumenHistorial;
  onVerConsulta: (idConsulta: number) => void;
}

export default function ResumenSalud({
  resumen,
  onVerConsulta,
}: ResumenSaludProps) {
  const {
    totalConsultas,
    totalCompletadas,
    porEspecialidad,
    urgenciasPorMes,
    ultimaConsulta,
    recurrencias,
  } = resumen;
  const masFrecuente = porEspecialidad[0];

  const totalesPorMes = urgenciasPorMes.map((m) =>
    NIVELES.reduce((suma, { nivel }) => suma + m.urgencias[nivel], 0),
  );
  const maximo = Math.max(0, ...totalesPorMes);

  return (
    <section aria-labelledby="titulo-resumen" className="mb-6 space-y-4">
      <h2 id="titulo-resumen" className="text-lg font-semibold text-gray-800">
        Mi resumen
      </h2>

      {/* Aviso de recurrencia: la misma especialidad varias veces en poco tiempo */}
      {recurrencias.map((r) => (
        <div
          key={r.idEspecialidad}
          role="alert"
          className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-semibold">
              Consultaste {r.cantidad} veces por {r.nombre} en los últimos{" "}
              {r.dias} días
            </p>
            <p className="mt-1">
              Si los síntomas siguen o vuelven, te recomendamos que te atienda
              un médico de {r.nombre} en persona.
            </p>
          </div>
        </div>
      ))}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
            <Activity className="w-3.5 h-3.5 text-primary" /> Consultas
          </p>
          <p className="text-2xl font-bold text-primary mt-1 tabular-nums">
            {totalConsultas}
          </p>
          <p className="text-xs text-gray-400">
            {totalCompletadas} completadas
          </p>
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
            <Stethoscope className="w-3.5 h-3.5 text-primary" /> Especialidad
            más frecuente
          </p>
          {masFrecuente ? (
            <>
              <p
                className="font-semibold text-gray-900 mt-1 truncate"
                title={masFrecuente.nombre}
              >
                {masFrecuente.nombre}
              </p>
              <p className="text-xs text-gray-400">
                {masFrecuente.cantidad}{" "}
                {masFrecuente.cantidad === 1 ? "vez" : "veces"}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-400 mt-1">Todavía no hay</p>
          )}
        </div>

        <div className="card p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
            <CalendarClock className="w-3.5 h-3.5 text-primary" /> Última
            consulta
          </p>
          {ultimaConsulta ? (
            <>
              <p className="font-semibold text-gray-900 mt-1">
                {fechaCorta(ultimaConsulta.fecha_consulta)}
              </p>
              <p className="text-xs text-gray-400 truncate">
                {ultimaConsulta.especialidad?.nombre ?? "—"}
                {ultimaConsulta.nivel_urgencia &&
                  ` · ${ETIQUETA_URGENCIA[ultimaConsulta.nivel_urgencia]}`}
              </p>
              <button
                type="button"
                onClick={() => onVerConsulta(ultimaConsulta.id_consulta)}
                className="flex items-center gap-1 mt-1 text-xs font-medium text-primary hover:underline"
              >
                <Eye className="w-3.5 h-3.5" /> Ver detalle
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-400 mt-1">Todavía no hay</p>
          )}
        </div>
      </div>

      {/* Urgencias de las consultas completadas, mes a mes */}
      <div className="card p-4">
        <p className="text-xs font-medium text-gray-500">
          Urgencia de tus consultas en los últimos {urgenciasPorMes.length}{" "}
          meses
        </p>

        {maximo === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">
            Sin consultas completadas en este período.
          </p>
        ) : (
          <>
            <div className="flex items-end gap-3 h-32 mt-4">
              {urgenciasPorMes.map((m, i) => {
                const total = totalesPorMes[i];
                const detalle = NIVELES.filter(
                  ({ nivel }) => m.urgencias[nivel] > 0,
                )
                  .map(({ nivel, texto }) => `${texto}: ${m.urgencias[nivel]}`)
                  .join(", ");
                return (
                  <div
                    key={m.mes}
                    className="flex-1 h-full flex flex-col items-center gap-1"
                  >
                    <span className="text-xs font-medium text-gray-500 tabular-nums">
                      {total > 0 ? total : ""}
                    </span>
                    <div className="relative w-full flex-1">
                      <div
                        className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-md overflow-hidden"
                        style={{ height: `${(total / maximo) * 100}%` }}
                        title={detalle || "Sin consultas"}
                      >
                        {NIVELES.map(({ nivel, color }) =>
                          m.urgencias[nivel] > 0 ? (
                            <div
                              key={nivel}
                              className={color}
                              style={{ flexGrow: m.urgencias[nivel] }}
                            />
                          ) : null,
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-gray-400">
                      {etiquetaMes(m.mes)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
              {NIVELES.map(({ nivel, texto, color }) => (
                <span
                  key={nivel}
                  className="flex items-center gap-1.5 text-xs text-gray-500"
                >
                  <span className={`w-2.5 h-2.5 rounded-sm ${color}`} /> {texto}
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
