"use client";

import { useState } from "react";
import { Cake, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { perfilService, PerfilUsuario } from "@/services/perfil.service";
import { mensajeDeError } from "@/lib/errores";

const EDAD_MAXIMA = 120; // mismo límite que el backend

interface FechaNacimientoProps {
  fechaNacimiento: string | null; // 'AAAA-MM-DD'
  onActualizado: (perfil: PerfilUsuario) => void;
}

/** 'AAAA-MM-DD' de hoy, en la hora del dispositivo */
function hoyISO(): string {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}

function calcularEdad(fecha: string): number {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoyISO().split("-").map(Number);
  const yaCumplio = mesHoy > mes || (mesHoy === mes && diaHoy >= dia);
  return anioHoy - anio - (yaCumplio ? 0 : 1);
}

/**
 * Mejora 1: la IA usa la edad para orientar mejor (por ejemplo, Pediatría).
 * Guardada aquí, el paciente no tiene que indicarla en cada consulta.
 */
export default function FechaNacimiento({
  fechaNacimiento,
  onActualizado,
}: FechaNacimientoProps) {
  const [fecha, setFecha] = useState(fechaNacimiento ?? "");
  const [guardando, setGuardando] = useState(false);
  const [alerta, setAlerta] = useState<{
    tipo: "exito" | "error";
    mensaje: string;
  } | null>(null);

  const hoy = hoyISO();
  const minima = `${Number(hoy.slice(0, 4)) - EDAD_MAXIMA}${hoy.slice(4)}`;
  const sinCambios = fecha === (fechaNacimiento ?? "");

  async function guardar(nueva: string | null) {
    if (nueva && (nueva > hoy || nueva < minima)) {
      setAlerta({
        tipo: "error",
        mensaje: `Ingresa una fecha de nacimiento real (no futura ni de hace más de ${EDAD_MAXIMA} años).`,
      });
      return;
    }

    setGuardando(true);
    setAlerta(null);
    const actualizado = await perfilService
      .actualizarPerfil({ fecha_nacimiento: nueva })
      .catch((err) => {
        setAlerta({
          tipo: "error",
          mensaje: mensajeDeError(
            err,
            "No se pudo guardar tu fecha de nacimiento. Intenta de nuevo.",
          ),
        });
        return null;
      })
      .finally(() => setGuardando(false));

    if (!actualizado) return;
    onActualizado(actualizado);
    setFecha(actualizado.fecha_nacimiento ?? "");
    setAlerta({
      tipo: "exito",
      mensaje: nueva
        ? "Listo. Med-IA va a usar tu edad en tus próximas consultas."
        : "Quitamos tu fecha de nacimiento. Puedes indicar tu edad en cada consulta.",
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fecha || sinCambios || guardando) return;
    guardar(fecha);
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8">
      <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-1">
        <Cake className="w-5 h-5 text-primary" />
        Datos para tu orientación
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Med-IA usa tu edad para orientarte mejor (por ejemplo, Pediatría para
        menores de 14 años). Así no tienes que indicarla en cada consulta.
      </p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4"
      >
        <div className="sm:w-56">
          <label
            htmlFor="perfil-fecha-nacimiento"
            className="block text-sm font-medium text-gray-700 mb-1.5"
          >
            Fecha de nacimiento
          </label>
          <input
            id="perfil-fecha-nacimiento"
            type="date"
            value={fecha}
            min={minima}
            max={hoy}
            onChange={(e) => {
              setFecha(e.target.value);
              setAlerta(null);
            }}
            disabled={guardando}
            className="input-field"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!fecha || sinCambios || guardando}
            className="btn-primary flex items-center gap-2 py-2.5 px-6"
          >
            {guardando && <Loader2 className="w-4 h-4 animate-spin" />}
            Guardar
          </button>
          {fechaNacimiento && (
            <button
              type="button"
              onClick={() => guardar(null)}
              disabled={guardando}
              className="text-sm font-medium text-gray-500 hover:text-red-600 disabled:opacity-50"
            >
              Quitar
            </button>
          )}
        </div>
      </form>

      {fechaNacimiento && sinCambios && (
        <p className="text-xs text-gray-400 mt-3">
          Tienes {calcularEdad(fechaNacimiento)} años según tu perfil.
        </p>
      )}

      {alerta && (
        <div
          role={alerta.tipo === "error" ? "alert" : "status"}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium mt-4 ${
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
          <span className="break-words min-w-0">{alerta.mensaje}</span>
        </div>
      )}
    </div>
  );
}
