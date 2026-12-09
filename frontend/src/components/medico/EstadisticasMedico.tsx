"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Loader2,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  Award,
  Sparkles,
} from "lucide-react";
import {
  medicoPanelService,
  EstadisticasMedico as Datos,
} from "@/services/medicoPanel.service";
import { mensajeDeError } from "@/lib/errores";
import { EsqueletoTarjetas } from "@/components/ui/Esqueleto";
import {
  URGENCIA_LABEL,
  URGENCIA_PUNTO,
} from "@/components/admin/BadgesConsulta";
import { NivelUrgencia } from "@/types";

const NIVELES: NivelUrgencia[] = ["emergencia", "alto", "medio", "bajo"];

/** 'AAAA-MM-DD' → 'DD/MM' */
function diaMes(fecha: string): string {
  const [, mes, dia] = fecha.split("-");
  return `${dia}/${mes}`;
}

/** Mejora 2: derivaciones de las últimas semanas (mismo estilo que GraficoBarras del admin) */
function BarrasPorSemana({ semanas }: { semanas: Datos["porSemana"] }) {
  const maximo = Math.max(0, ...semanas.map((s) => s.total));
  if (maximo === 0) {
    return (
      <p className="text-sm text-gray-400 text-center py-8">
        Sin derivaciones en las últimas {semanas.length} semanas.
      </p>
    );
  }
  return (
    <div className="flex items-end gap-1.5 sm:gap-2 h-36 mt-2">
      {semanas.map((s, i) => {
        const actual = i === semanas.length - 1;
        const altura = (s.total / maximo) * 80;
        return (
          <div
            key={s.desde}
            className="flex-1 h-full flex flex-col items-center gap-1.5 min-w-0"
          >
            <div className="relative w-full flex-1">
              <div
                className={`absolute inset-x-0 bottom-0 rounded-t-lg ${actual ? "bg-primary" : "bg-primary/60"}`}
                style={{
                  height: `${altura}%`,
                  minHeight: s.total > 0 ? "4px" : "0",
                }}
                title={`Semana del ${diaMes(s.desde)}: ${s.total}`}
              />
              <span
                className="absolute inset-x-0 text-center text-xs font-medium text-gray-500 tabular-nums"
                style={{ bottom: `calc(${altura}% + 4px)` }}
              >
                {s.total}
              </span>
            </div>
            <span
              className={`text-[11px] truncate ${actual ? "font-semibold text-primary" : "text-gray-400"}`}
            >
              {actual ? "Esta" : diaMes(s.desde)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Mejora 2: a qué urgencias fue derivado en el período */
function PorUrgencia({ conteo }: { conteo: Datos["porUrgencia"] }) {
  const total = NIVELES.reduce((suma, n) => suma + conteo[n], 0);
  return (
    <ul className="space-y-2">
      {NIVELES.map((nivel) => (
        <li key={nivel} className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-2 w-28 flex-shrink-0 text-gray-600">
            <span className={`w-2 h-2 rounded-full ${URGENCIA_PUNTO[nivel]}`} />
            {URGENCIA_LABEL[nivel]}
          </span>
          <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
            <span
              className={`block h-full rounded-full ${URGENCIA_PUNTO[nivel]}`}
              style={{ width: `${total ? (conteo[nivel] / total) * 100 : 0}%` }}
            />
          </span>
          <span className="w-8 text-right tabular-nums font-medium text-gray-700">
            {conteo[nivel]}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Compara el mes actual con el anterior (HU-061 CA-4) */
function tendencia(actual: number, anterior: number) {
  if (actual === anterior)
    return {
      texto: "Igual que el mes anterior",
      Icono: Minus,
      clases: "text-gray-500",
    };
  const sube = actual > anterior;
  const texto =
    anterior === 0
      ? `+${actual} respecto al mes anterior`
      : `${sube ? "+" : ""}${Math.round(((actual - anterior) / anterior) * 100)} % respecto al mes anterior`;
  return sube
    ? { texto, Icono: TrendingUp, clases: "text-green-600" }
    : { texto, Icono: TrendingDown, clases: "text-red-600" };
}

function describirPeriodo(datos: Datos, personalizado: boolean): string {
  if (datos.desde && datos.hasta)
    return `Del ${datos.desde} al ${datos.hasta}${personalizado ? "" : " (último mes)"}`;
  if (datos.desde) return `Desde el ${datos.desde}`;
  if (datos.hasta) return `Hasta el ${datos.hasta}`;
  return "Todas las fechas";
}

/** HU-061: cuántas veces el médico fue sugerido a pacientes */
export default function EstadisticasMedico() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ultimaPeticion = useRef(0);

  const rangoInvalido = Boolean(desde && hasta && desde > hasta);
  const personalizado = Boolean(desde || hasta);

  useEffect(() => {
    if (rangoInvalido) return;
    const peticion = ++ultimaPeticion.current;
    setCargando(true);
    setError(null);
    medicoPanelService
      .obtenerEstadisticas({ desde, hasta }) // CA-3: se actualiza con el período elegido
      .then(
        (respuesta) =>
          peticion === ultimaPeticion.current && setDatos(respuesta),
      )
      .catch(
        (err) =>
          peticion === ultimaPeticion.current &&
          setError(
            mensajeDeError(err, "No se pudieron cargar tus estadísticas."),
          ),
      )
      .finally(() => peticion === ultimaPeticion.current && setCargando(false));
  }, [desde, hasta, rangoInvalido]);

  const comparacion = datos
    ? tendencia(datos.mesActual, datos.mesAnterior)
    : null;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary-100 flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-800">
              Mis derivaciones
            </h3>
            <p className="text-xs text-gray-400">
              Veces que el triage te sugirió a un paciente
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-gray-500">
            Desde
            <input
              id="estadisticas-desde"
              type="date"
              value={desde}
              max={hasta || undefined}
              onChange={(e) => setDesde(e.target.value)}
              className="input-field py-1.5 mt-1 text-sm"
            />
          </label>
          <label className="text-xs text-gray-500">
            Hasta
            <input
              id="estadisticas-hasta"
              type="date"
              value={hasta}
              min={desde || undefined}
              onChange={(e) => setHasta(e.target.value)}
              className="input-field py-1.5 mt-1 text-sm"
            />
          </label>
          {personalizado && (
            <button
              type="button"
              onClick={() => {
                setDesde("");
                setHasta("");
              }}
              className="text-xs text-primary hover:underline pb-2.5"
            >
              Último mes
            </button>
          )}
        </div>
      </div>

      {rangoInvalido ? (
        <p role="alert" className="text-sm text-red-600">
          La fecha &quot;Desde&quot; no puede ser posterior a &quot;Hasta&quot;.
        </p>
      ) : error ? (
        <p
          role="alert"
          className="flex items-center gap-2 text-sm text-red-600"
        >
          <AlertCircle className="w-4 h-4" /> {error}
        </p>
      ) : !datos ? (
        <EsqueletoTarjetas cantidad={2} />
      ) : (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-4 transition-opacity ${cargando ? "opacity-50" : ""}`}
        >
          {/* CA-1 / CA-2 */}
          <div className="bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-400">
              {describirPeriodo(datos, personalizado)}
            </p>
            {datos.total > 0 ? (
              <p className="mt-1">
                <span className="text-3xl font-bold text-gray-900">
                  {datos.total}
                </span>{" "}
                <span className="text-sm text-gray-500">
                  {datos.total === 1 ? "vez sugerido" : "veces sugerido"}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-sm font-medium text-gray-500">
                Sin derivaciones en este período
              </p>
            )}
          </div>

          {/* CA-4 */}
          <div className="bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-400">Este mes frente al anterior</p>
            <p className="mt-1 text-sm text-gray-700">
              <span className="text-2xl font-bold text-gray-900">
                {datos.mesActual}
              </span>{" "}
              este mes ·{" "}
              <span className="font-semibold">{datos.mesAnterior}</span> el mes
              pasado
            </p>
            {comparacion && (
              <p
                className={`flex items-center gap-1.5 mt-1 text-xs font-medium ${comparacion.clases}`}
              >
                <comparacion.Icono className="w-3.5 h-3.5" />
                {comparacion.texto}
              </p>
            )}
          </div>

          {/* Mejora 2: detalle de las derivaciones */}
          <div className="sm:col-span-2 bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-400">
              Últimas {datos.porSemana.length} semanas
            </p>
            <BarrasPorSemana semanas={datos.porSemana} />
          </div>

          {datos.total > 0 && (
            <>
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-400 mb-3">
                  Por urgencia, en el período
                </p>
                <PorUrgencia conteo={datos.porUrgencia} />
              </div>
              <div className="grid grid-cols-1 gap-4">
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs text-gray-400">
                    <Award className="w-3.5 h-3.5" /> Primera opción
                  </p>
                  <p className="mt-1 text-sm text-gray-700">
                    <span className="text-2xl font-bold text-gray-900">
                      {datos.primeraOpcion}
                    </span>{" "}
                    de {datos.total} {datos.total === 1 ? "vez" : "veces"}{" "}
                    fuiste el primero sugerido
                  </p>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs text-gray-400">
                    <Sparkles className="w-3.5 h-3.5" /> Coincidencia con tus
                    áreas
                  </p>
                  <p className="mt-1 text-sm text-gray-700">
                    <span className="text-2xl font-bold text-gray-900">
                      {datos.conAfinidad.porcentaje} %
                    </span>{" "}
                    de tus derivaciones ({datos.conAfinidad.cantidad})
                  </p>
                  {datos.conAfinidad.areas.length > 0 ? (
                    <p className="text-xs text-gray-500 mt-1">
                      Más frecuentes:{" "}
                      {datos.conAfinidad.areas
                        .map((a) => `${a.area} (${a.cantidad})`)
                        .join(", ")}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500 mt-1">
                      Ninguna derivación del período coincidió con tus áreas de
                      atención.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
