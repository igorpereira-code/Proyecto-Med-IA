"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

// Mismas reglas que valida el backend (medico.controller.ts)
export const MAX_AREAS = 8;
export const MIN_LARGO_AREA = 3;
export const MAX_LARGO_AREA = 40;

interface AreasAtencionProps {
  areas: string[];
  onChange: (areas: string[]) => void;
  disabled?: boolean;
}

/** Mejora 2: áreas de atención del médico como chips (máximo 8) */
export default function AreasAtencion({
  areas,
  onChange,
  disabled = false,
}: AreasAtencionProps) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lleno = areas.length >= MAX_AREAS;

  function agregar() {
    const area = texto.trim().replace(/\s+/g, " ");
    if (!area) return;
    if (area.length < MIN_LARGO_AREA || area.length > MAX_LARGO_AREA) {
      setError(
        `Cada área debe tener entre ${MIN_LARGO_AREA} y ${MAX_LARGO_AREA} caracteres.`,
      );
      return;
    }
    if (areas.some((a) => a.toLowerCase() === area.toLowerCase())) {
      setError("Esa área ya está en tu lista.");
      return;
    }
    onChange([...areas, area]);
    setTexto("");
    setError(null);
  }

  return (
    <div>
      {areas.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {areas.map((area) => (
            <span
              key={area}
              className="inline-flex items-center gap-1 text-xs font-medium pl-3 pr-1.5 py-1 rounded-full bg-primary-100 text-primary"
            >
              {area}
              <button
                type="button"
                onClick={() => onChange(areas.filter((a) => a !== area))}
                disabled={disabled}
                aria-label={`Quitar ${area}`}
                className="p-0.5 rounded-full hover:bg-white/70"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          id="medico-areas"
          type="text"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setError(null);
          }}
          // Si escribió un área y pasa a otro campo (o a "Guardar cambios") sin tocar "Agregar",
          // se agrega igual para que no se pierda en silencio
          onBlur={agregar}
          onKeyDown={(e) => {
            // Enter agrega el área en lugar de enviar todo el formulario
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
          maxLength={MAX_LARGO_AREA}
          disabled={disabled || lleno}
          placeholder={
            lleno ? `Máximo ${MAX_AREAS} áreas` : "Ej. dolor de cabeza"
          }
          aria-invalid={Boolean(error)}
          className={`input-field ${error ? "border-red-300 focus:ring-red-400" : ""}`}
        />
        <button
          type="button"
          onClick={agregar}
          disabled={disabled || lleno || !texto.trim()}
          className="flex items-center gap-1 text-sm font-medium px-4 rounded-lg border border-primary text-primary
                     hover:bg-primary-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          Agregar
        </button>
      </div>
      <div className="flex justify-between gap-4 mt-1">
        <p role={error ? "alert" : undefined} className="text-xs text-red-600">
          {error}
        </p>
        <p className="text-xs text-gray-400 flex-shrink-0">
          {areas.length} / {MAX_AREAS}
        </p>
      </div>
      <p className="text-xs text-gray-400 mt-1">
        Escribe síntomas o motivos que atiendes, por ejemplo: dolor de cabeza,
        mareos.
      </p>
    </div>
  );
}
