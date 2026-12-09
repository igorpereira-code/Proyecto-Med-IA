"use client";

import { useState } from "react";
import {
  CalendarClock,
  Plus,
  Trash2,
  Copy,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { BloqueHorario } from "@/types";
import {
  medicoPanelService,
  PerfilMedico,
} from "@/services/medicoPanel.service";
import { mensajeDeError } from "@/lib/errores";
import {
  DIAS_SEMANA,
  ORDEN_SEMANA,
  MAX_BLOQUES_POR_DIA,
  aMinutos,
  bloquesDelDia,
  errorDelDia,
} from "@/lib/horarios";

const DIAS_HABILES = [2, 3, 4, 5]; // martes a viernes reciben la copia del lunes
const BLOQUE_POR_DEFECTO = { hora_inicio: "08:00", hora_fin: "12:00" };

interface HorarioSemanalProps {
  perfil: PerfilMedico;
  onActualizado: (perfil: PerfilMedico) => void;
}

/** "13:30" + 240 min → "17:30" (sin pasar de 23:59) */
function sumarMinutos(hora: string, minutos: number): string {
  const total = Math.min(aMinutos(hora) + minutos, 23 * 60 + 59);
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** Para comparar si hubo cambios, sin importar el orden */
function claveHorario(bloques: BloqueHorario[]): string {
  return ORDEN_SEMANA.map((dia) =>
    bloquesDelDia(bloques, dia)
      .map((b) => `${dia}-${b.hora_inicio}-${b.hora_fin}`)
      .join(","),
  ).join("|");
}

/**
 * Mejora 2: horario semanal de atención. Con él, el sistema calcula solo
 * "Atiende ahora", "Hoy desde las 15:00" o "Próxima atención: lunes 08:00".
 */
export default function HorarioSemanal({
  perfil,
  onActualizado,
}: HorarioSemanalProps) {
  const guardado = perfil.horarios ?? [];
  const [bloques, setBloques] = useState<BloqueHorario[]>(guardado);
  const [guardando, setGuardando] = useState(false);
  const [alerta, setAlerta] = useState<{
    tipo: "exito" | "error";
    mensaje: string;
  } | null>(null);

  const errores = Object.fromEntries(
    ORDEN_SEMANA.map((dia) => [dia, errorDelDia(bloquesDelDia(bloques, dia))]),
  ) as Record<number, string | null>;
  const hayErrores = Object.values(errores).some(Boolean);
  const sinCambios = claveHorario(bloques) === claveHorario(guardado);

  function cambiar(nuevos: BloqueHorario[]) {
    setBloques(nuevos);
    setAlerta(null);
  }

  function agregar(dia: number) {
    const delDia = bloquesDelDia(bloques, dia);
    const ultimo = delDia[delDia.length - 1];
    const nuevo = ultimo
      ? {
          hora_inicio: ultimo.hora_fin,
          hora_fin: sumarMinutos(ultimo.hora_fin, 4 * 60),
        }
      : BLOQUE_POR_DEFECTO;
    cambiar([...bloques, { dia_semana: dia, ...nuevo }]);
  }

  function editar(bloque: BloqueHorario, cambios: Partial<BloqueHorario>) {
    cambiar(bloques.map((b) => (b === bloque ? { ...b, ...cambios } : b)));
  }

  function quitar(bloque: BloqueHorario) {
    cambiar(bloques.filter((b) => b !== bloque));
  }

  function copiarLunes() {
    const lunes = bloquesDelDia(bloques, 1);
    cambiar([
      ...bloques.filter((b) => !DIAS_HABILES.includes(b.dia_semana)),
      ...DIAS_HABILES.flatMap((dia) =>
        lunes.map((b) => ({ ...b, dia_semana: dia })),
      ),
    ]);
  }

  async function guardar() {
    if (hayErrores || sinCambios) return;
    setGuardando(true);
    setAlerta(null);
    const actualizado = await medicoPanelService
      .guardarHorarios(bloques)
      .catch((err) => {
        setAlerta({
          tipo: "error",
          mensaje: mensajeDeError(
            err,
            "No se pudo guardar tu horario. Intenta de nuevo.",
          ),
        });
        return null;
      })
      .finally(() => setGuardando(false));

    if (!actualizado) return;
    onActualizado(actualizado);
    setBloques(actualizado.horarios ?? []);
    setAlerta({
      tipo: "exito",
      mensaje: actualizado.horarios?.length
        ? "Tu horario se guardó. Los pacientes ya ven cuándo atiendes."
        : "Quitaste tu horario. Vas a aparecer al final de las sugerencias hasta que cargues uno.",
    });
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
            <CalendarClock className="w-4 h-4 text-blue-600" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-800">
              Horario de atención
            </h3>
            <p className="text-xs text-gray-400">
              En hora de Bolivia. Med-IA no agenda citas: solo informa cuándo
              atiendes.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={copiarLunes}
          disabled={guardando || bloquesDelDia(bloques, 1).length === 0}
          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-gray-200
                     text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Copy className="w-3.5 h-3.5" />
          Repetir el lunes de martes a viernes
        </button>
      </div>

      <div className="divide-y divide-gray-100">
        {ORDEN_SEMANA.map((dia) => {
          // Sin reordenar mientras se escribe: el foco no salta de un bloque a otro
          const delDia = bloques.filter((b) => b.dia_semana === dia);
          const error = errores[dia];
          return (
            <div
              key={dia}
              className="py-3 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4"
            >
              <p className="sm:w-24 sm:pt-2 text-sm font-medium text-gray-700 flex-shrink-0">
                {DIAS_SEMANA[dia]}
              </p>
              <div className="flex-1 min-w-0 space-y-2">
                {delDia.length === 0 && (
                  <p className="text-sm text-gray-400 sm:pt-2">No atiende</p>
                )}
                {delDia.map((bloque, i) => (
                  <div
                    key={bloques.indexOf(bloque)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="time"
                      value={bloque.hora_inicio}
                      onChange={(e) =>
                        editar(bloque, { hora_inicio: e.target.value })
                      }
                      disabled={guardando}
                      aria-label={`${DIAS_SEMANA[dia]}, bloque ${i + 1}: hora de inicio`}
                      className="input-field py-1.5 text-sm w-full max-w-[8.5rem]"
                    />
                    <span className="text-gray-400 text-sm">a</span>
                    <input
                      type="time"
                      value={bloque.hora_fin}
                      onChange={(e) =>
                        editar(bloque, { hora_fin: e.target.value })
                      }
                      disabled={guardando}
                      aria-label={`${DIAS_SEMANA[dia]}, bloque ${i + 1}: hora de fin`}
                      className="input-field py-1.5 text-sm w-full max-w-[8.5rem]"
                    />
                    <button
                      type="button"
                      onClick={() => quitar(bloque)}
                      disabled={guardando}
                      aria-label={`Quitar el bloque ${i + 1} del ${DIAS_SEMANA[dia].toLowerCase()}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors flex-shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {error && (
                  <p role="alert" className="text-xs text-red-600">
                    {error}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => agregar(dia)}
                disabled={guardando || delDia.length >= MAX_BLOQUES_POR_DIA}
                className="self-start flex items-center gap-1 text-xs font-medium text-primary hover:underline
                           disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed sm:pt-2.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar bloque
              </button>
            </div>
          );
        })}
      </div>

      {alerta && (
        <div
          role={alerta.tipo === "exito" ? "status" : "alert"}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
            alerta.tipo === "exito"
              ? "bg-green-50 text-green-700"
              : "bg-red-50 text-red-700"
          }`}
        >
          {alerta.tipo === "exito" ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {alerta.mensaje}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
        {!sinCambios && (
          <button
            type="button"
            onClick={() => cambiar(guardado)}
            disabled={guardando}
            className="text-sm text-gray-500 hover:underline"
          >
            Descartar cambios
          </button>
        )}
        <button
          type="button"
          onClick={guardar}
          disabled={guardando || hayErrores || sinCambios}
          className="btn-primary flex items-center justify-center gap-2 py-2.5 px-6"
        >
          {guardando && <Loader2 className="w-4 h-4 animate-spin" />}
          Guardar horario
        </button>
      </div>
    </div>
  );
}
