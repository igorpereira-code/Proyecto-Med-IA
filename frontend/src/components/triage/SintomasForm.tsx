"use client";

import { useState } from "react";
import Link from "next/link";
import { Stethoscope, AlertCircle, AlertTriangle } from "lucide-react";
import { ContadorConsultas } from "@/services/triage.service";

const MIN_CARACTERES = 20;
const MAX_CARACTERES = 500;
const EDAD_MAXIMA = 120; // mismo límite que el backend

interface SintomasFormProps {
  onSubmit: (descripcion: string, edad?: number) => void;
  cargando: boolean;
  contador: ContadorConsultas | null; // null mientras carga o si no se pudo obtener
  /** Mejora 1: visitante o paciente sin fecha de nacimiento en su perfil */
  pedirEdad?: boolean;
  /** Paciente registrado: se le sugiere guardar la fecha en su perfil */
  sugerirPerfil?: boolean;
}

/** '' = no la indicó; null = fuera de rango (el campo solo acepta dígitos) */
function leerEdad(valor: string): number | undefined | null {
  if (!valor) return undefined;
  const edad = Number(valor);
  return edad <= EDAD_MAXIMA ? edad : null;
}

function formatearReinicio(iso: string): string {
  const fecha = new Date(iso);
  const hora = fecha.toLocaleTimeString("es-BO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dia = fecha.toLocaleDateString("es-BO", {
    day: "numeric",
    month: "long",
  });
  return `${hora} del ${dia}`;
}

export default function SintomasForm({
  onSubmit,
  cargando,
  contador,
  pedirEdad = false,
  sugerirPerfil = false,
}: SintomasFormProps) {
  const [descripcion, setDescripcion] = useState("");
  const [edad, setEdad] = useState("");

  const caracteresActuales = descripcion.trim().length;
  const edadIndicada = pedirEdad ? leerEdad(edad) : undefined;
  const edadInvalida = edadIndicada === null;
  const descripcionValida = caracteresActuales >= MIN_CARACTERES;
  const esValido = descripcionValida && !edadInvalida;
  const limiteSuperado = contador?.restantes === 0;
  const quedaUna = contador?.restantes === 1;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!esValido || cargando || limiteSuperado) return;
    onSubmit(descripcion.trim(), edadIndicada ?? undefined);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Límite alcanzado */}
      {contador && limiteSuperado && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">
            Alcanzaste el límite de {contador.limite} consultas de hoy. Podrás
            hacer una nueva consulta desde las{" "}
            <span className="font-semibold">
              {formatearReinicio(contador.reinicio)}
            </span>
            .
          </p>
        </div>
      )}

      {/* Última consulta disponible */}
      {contador && quedaUna && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4">
          <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-700">
            Te queda <span className="font-semibold">1 consulta</span>{" "}
            disponible hoy.
          </p>
        </div>
      )}

      {/* Contador normal */}
      {contador && !limiteSuperado && !quedaUna && (
        <p className="text-sm text-gray-500">
          Consultas disponibles hoy:{" "}
          <span className="font-semibold text-green-600">
            {contador.restantes} de {contador.limite}
          </span>
        </p>
      )}

      {/* Textarea */}
      <div>
        <label
          htmlFor="sintomas"
          className="block text-sm font-medium text-gray-700 mb-2"
        >
          Describe tus síntomas
        </label>
        <textarea
          id="sintomas"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          maxLength={MAX_CARACTERES}
          disabled={limiteSuperado || cargando}
          rows={5}
          placeholder="Ej: Me duele mucho la cabeza desde esta mañana, veo borroso y tengo náuseas. El dolor comenzó de repente..."
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 placeholder-gray-400
                     focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent
                     disabled:bg-gray-50 disabled:text-gray-400 resize-none"
        />
        <div className="flex justify-between mt-1">
          <p className="text-xs text-gray-400">
            {!descripcionValida &&
              caracteresActuales > 0 &&
              `Mínimo ${MIN_CARACTERES} caracteres`}
          </p>
          <p
            className={`text-xs ${caracteresActuales > MAX_CARACTERES * 0.9 ? "text-amber-600" : "text-gray-400"}`}
          >
            {caracteresActuales} / {MAX_CARACTERES}
          </p>
        </div>
      </div>

      {/* Mejora 1: con la edad la IA orienta mejor (Pediatría, bebés, adultos mayores) */}
      {pedirEdad && (
        <div>
          <label
            htmlFor="edad"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Edad <span className="font-normal text-gray-400">(opcional)</span>
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="relative w-full sm:w-32 flex-shrink-0">
              <input
                id="edad"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={edad}
                onChange={(e) =>
                  setEdad(e.target.value.replace(/\D/g, "").slice(0, 3))
                }
                disabled={limiteSuperado || cargando}
                aria-invalid={edadInvalida}
                aria-describedby="edad-ayuda"
                placeholder="Ej: 34"
                className="w-full rounded-lg border border-gray-300 pl-4 pr-12 py-2.5 text-sm text-gray-900 placeholder-gray-400
                           focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent
                           disabled:bg-gray-50 disabled:text-gray-400"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 pointer-events-none">
                años
              </span>
            </div>
            <p id="edad-ayuda" className="text-xs text-gray-400">
              {edadInvalida ? (
                <span className="text-red-600">
                  Ingresa una edad entre 0 y {EDAD_MAXIMA} años.
                </span>
              ) : (
                <>
                  Nos ayuda a orientarte mejor (por ejemplo, Pediatría para
                  menores de 14 años).
                  {sugerirPerfil && (
                    <>
                      {" "}
                      También puedes guardar tu fecha de nacimiento en{" "}
                      <Link
                        href="/perfil"
                        className="text-primary font-medium hover:underline"
                      >
                        Mi Perfil
                      </Link>
                      .
                    </>
                  )}
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Botón */}
      <button
        type="submit"
        disabled={!esValido || cargando || limiteSuperado}
        className="w-full flex items-center justify-center gap-2 bg-primary text-white font-medium
                   py-3 px-6 rounded-lg transition-colors
                   hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {cargando ? (
          <>
            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            Analizando síntomas...
          </>
        ) : (
          <>
            <Stethoscope className="w-5 h-5" />
            Iniciar Triage
          </>
        )}
      </button>

      {/* Aviso no diagnóstico */}
      <p className="text-xs text-center text-gray-400">
        Med-IA te orienta hacia el especialista correcto. No emite diagnósticos
        médicos.
      </p>
    </form>
  );
}
