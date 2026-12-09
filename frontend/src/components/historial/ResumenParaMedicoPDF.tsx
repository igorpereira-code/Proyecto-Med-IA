"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { Consulta } from "@/types";
import { URGENCIA_LABEL } from "@/components/admin/BadgesConsulta";
import {
  descargarPDF,
  fechaHoraLegible,
  fechaParaArchivo,
} from "@/lib/exportar";

// ─── "Descargar resumen para tu médico" (Mejora 3) ───────────────────────────
// Una consulta completada en una hoja, para llevarla impresa o mostrarla en el celular.

function vinculada(c: NonNullable<Consulta["consulta_relacionada"]>): string {
  return [
    fechaHoraLegible(c.fecha_consulta),
    c.especialidad_sugerida?.nombre,
    c.nivel_urgencia
      ? `urgencia ${URGENCIA_LABEL[c.nivel_urgencia].toLowerCase()}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Filas "Dato | Detalle" del PDF; las vacías no se incluyen */
function filasResumen(consulta: Consulta): [string, string][] {
  const filas: [string, string | null | undefined][] = [
    ["Fecha de la consulta", fechaHoraLegible(consulta.fecha_consulta)],
    ["Síntomas descritos", consulta.descripcion_sintomas],
    ["Resumen de la IA", consulta.resumen_sintomas],
    [
      "Síntomas identificados",
      consulta.sintomas_extraidos
        ?.map((s) =>
          [s.descripcion, s.zona_cuerpo, s.duracion_estimada]
            .filter(Boolean)
            .join(" · "),
        )
        .join("\n"),
    ],
    [
      "Preguntas y respuestas",
      consulta.rondas
        ?.flatMap((r) => r.preguntas)
        .map((p) => `P: ${p.pregunta}\nR: ${p.respuesta || "Sin respuesta"}`)
        .join("\n\n"),
    ],
    ["Especialidad sugerida", consulta.especialidad_sugerida?.nombre],
    [
      "Nivel de urgencia",
      consulta.nivel_urgencia ? URGENCIA_LABEL[consulta.nivel_urgencia] : null,
    ],
    ["Motivo de la derivación", consulta.motivo_derivacion],
    [
      "Consulta anterior relacionada",
      consulta.consulta_relacionada
        ? [
            vinculada(consulta.consulta_relacionada),
            consulta.explicacion_relacion,
          ]
            .filter(Boolean)
            .join("\n")
        : null,
    ],
    [
      "Consultas posteriores relacionadas",
      consulta.consultas_posteriores?.map(vinculada).join("\n"),
    ],
    [
      "Médicos sugeridos",
      consulta.medicos_sugeridos
        ?.map(({ medico }) =>
          [medico.usuario?.nombre, medico.centro_salud?.nombre]
            .filter(Boolean)
            .join(" · "),
        )
        .join("\n"),
    ],
  ];
  return filas.filter((fila): fila is [string, string] =>
    Boolean(fila[1]?.trim()),
  );
}

interface ResumenParaMedicoPDFProps {
  consulta: Consulta;
  nombrePaciente?: string;
}

export default function ResumenParaMedicoPDF({
  consulta,
  nombrePaciente,
}: ResumenParaMedicoPDFProps) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState(false);

  // Solo las completadas tienen un resultado que mostrarle al médico
  if (consulta.estado !== "completada") return null;

  async function descargar() {
    setGenerando(true);
    setError(false);
    try {
      await descargarPDF({
        nombreArchivo: `med-ia-resumen-consulta-${consulta.id_consulta}-${fechaParaArchivo()}.pdf`,
        titulo: "Resumen de consulta para tu médico",
        detalles: [
          ...(nombrePaciente ? [`Paciente: ${nombrePaciente}`] : []),
          "Orientación preliminar generada por IA: no reemplaza el diagnóstico de un médico.",
        ],
        columnas: ["Dato", "Detalle"],
        filas: filasResumen(consulta),
        mensajeVacio: "La consulta no tiene datos para mostrar.",
      });
    } catch {
      setError(true);
    } finally {
      setGenerando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={descargar}
        disabled={generando}
        className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {generando ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <FileDown className="w-4 h-4" />
        )}
        Descargar resumen para tu médico
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          No se pudo generar el PDF. Intenta de nuevo.
        </p>
      )}
    </div>
  );
}
