"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { triageService } from "@/services/triage.service";
import {
  Consulta,
  EstadoConsulta,
  NivelUrgencia,
  HistorialPaginado,
  ResumenHistorial,
} from "@/types";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import HistorialFiltros, {
  FiltrosHistorial,
  FILTROS_VACIOS,
  OpcionEspecialidad,
} from "@/components/historial/HistorialFiltros";
import ResumenSalud from "@/components/historial/ResumenSalud";
import ResumenParaMedicoPDF from "@/components/historial/ResumenParaMedicoPDF";
import { useAuth } from "@/hooks/useAuth";
import ConfirmarDialogo from "@/components/admin/ConfirmarDialogo";
import Modal from "@/components/admin/Modal";
import DetalleConsulta from "@/components/admin/DetalleConsulta";
import { ConsultaDetalleAdmin } from "@/services/admin.service";
import { esCasoComplejo } from "@/lib/triage";
import {
  descargarPDF,
  fechaParaArchivo,
  fechaHoraLegible,
} from "@/lib/exportar";
import { mensajeDeError } from "@/lib/errores";
import {
  Calendar,
  ClipboardList,
  AlertCircle,
  SearchX,
  FileDown,
  Loader2,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { EsqueletoPagina, EsqueletoFilas } from "@/components/ui/Esqueleto";

// ─── Helpers ───────────────────────────────────────────────────────────────────

// Mejora 3: la paginación y los filtros los hace el servidor (10 por página, HU-025 CA-4).
// Los filtros esperan un momento antes de pedir datos: así no se hace una
// petición por cada cambio mientras el paciente elige fechas.
const RETRASO_FILTROS_MS = 400;

/** El detalle reusa el componente del administrador: se adapta la consulta a su forma */
function aDetalle(consulta: Consulta): ConsultaDetalleAdmin {
  return {
    id_consulta: consulta.id_consulta,
    descripcion_sintomas: consulta.descripcion_sintomas,
    nivel_urgencia: consulta.nivel_urgencia ?? null,
    estado: consulta.estado,
    fecha_consulta: consulta.fecha_consulta,
    especialidad_sugerida: consulta.especialidad_sugerida ?? null,
    paciente: null,
    motivo_derivacion: consulta.motivo_derivacion ?? null,
    resumen_sintomas: consulta.resumen_sintomas ?? null,
    sintomas_extraidos: consulta.sintomas_extraidos ?? [],
    rondas: consulta.rondas ?? [],
    medicos_sugeridos: (consulta.medicos_sugeridos ?? []).map(({ medico }) => ({
      medico: {
        id_medico: medico.id_medico,
        usuario: { nombre: medico.usuario?.nombre ?? "Médico" },
        especialidad: { nombre: medico.especialidad?.nombre ?? "—" },
        centro_salud: { nombre: medico.centro_salud?.nombre ?? "—" },
      },
    })),
    // Mejora 3: bloque "Seguimiento"
    explicacion_relacion: consulta.explicacion_relacion ?? null,
    consulta_relacionada: consulta.consulta_relacionada ?? null,
    consultas_posteriores: consulta.consultas_posteriores ?? [],
  };
}

type EstadoDetalle =
  | { tipo: "cargando" }
  | { tipo: "listo"; consulta: Consulta }
  | { tipo: "error"; mensaje: string };

const ETIQUETA_URGENCIA: Record<
  NivelUrgencia,
  { texto: string; clases: string }
> = {
  bajo: { texto: "Baja", clases: "badge-urgencia-bajo" },
  medio: { texto: "Media", clases: "badge-urgencia-medio" },
  alto: { texto: "Alta", clases: "badge-urgencia-alto" },
  emergencia: { texto: "Emergencia", clases: "badge-urgencia-alto" },
};

const BORDE_URGENCIA: Record<NivelUrgencia, string> = {
  bajo: "border-l-green-400",
  medio: "border-l-amber-400",
  alto: "border-l-red-500",
  emergencia: "border-l-red-700",
};

// Solo se muestra para las que no terminaron: las completadas ya tienen su urgencia
const ETIQUETA_ESTADO: Partial<
  Record<EstadoConsulta, { texto: string; clases: string }>
> = {
  cancelada: { texto: "Cancelada", clases: "bg-red-100 text-red-700" },
  // HU-053: la IA ya tiene un resultado, pero el paciente no lo confirmó
  esperando_confirmacion: {
    texto: "Por confirmar",
    clases: "bg-sky-100 text-sky-700",
  },
  esperando_respuestas: {
    texto: "Sin terminar",
    clases: "bg-amber-100 text-amber-700",
  },
  en_proceso: { texto: "Sin terminar", clases: "bg-amber-100 text-amber-700" },
};

function formatearFecha(fechaISO: string): string {
  return new Date(fechaISO).toLocaleDateString("es-BO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hayFiltrosActivos(filtros: FiltrosHistorial): boolean {
  return Object.values(filtros).some((valor) => valor !== "");
}

/** Filtros activos en texto, para el encabezado del PDF (HU-064 CA-3) */
function describirFiltros(
  filtros: FiltrosHistorial,
  especialidades: OpcionEspecialidad[],
): string[] {
  const lineas: string[] = [];
  if (filtros.desde || filtros.hasta) {
    lineas.push(
      `Período: ${filtros.desde ? `desde el ${filtros.desde}` : ""}${filtros.desde && filtros.hasta ? " " : ""}${filtros.hasta ? `hasta el ${filtros.hasta}` : ""}`,
    );
  }
  if (filtros.especialidad) {
    const nombre = especialidades.find(
      (e) => String(e.idEspecialidad) === filtros.especialidad,
    )?.nombre;
    lineas.push(`Especialidad: ${nombre ?? "—"}`);
  }
  if (filtros.urgencia)
    lineas.push(`Urgencia: ${ETIQUETA_URGENCIA[filtros.urgencia].texto}`);
  if (filtros.estado)
    lineas.push(
      `Estado: ${filtros.estado === "completada" ? "Completada" : (ETIQUETA_ESTADO[filtros.estado]?.texto ?? filtros.estado)}`,
    );
  return lineas;
}

/** HU-064: PDF con todas las consultas filtradas (no solo la página), de la más reciente a la más antigua */
async function descargarHistorialPDF(
  consultas: Consulta[],
  detallesFiltros: string[],
) {
  await descargarPDF({
    nombreArchivo: `med-ia-mi-historial-${fechaParaArchivo()}.pdf`,
    titulo: "Mi historial de consultas",
    detalles: [
      ...detallesFiltros,
      "Orientación preliminar generada por IA: no reemplaza el diagnóstico de un médico.",
    ],
    columnas: [
      "Fecha",
      "Síntomas",
      "Especialidad",
      "Urgencia",
      "Médicos recomendados",
    ],
    filas: consultas.map((c) => [
      fechaHoraLegible(c.fecha_consulta),
      c.descripcion_sintomas,
      c.especialidad_sugerida?.nombre ??
        ETIQUETA_ESTADO[c.estado]?.texto ??
        "—",
      c.nivel_urgencia ? ETIQUETA_URGENCIA[c.nivel_urgencia].texto : "—",
      c.medicos_sugeridos
        ?.map(({ medico }) => medico.usuario?.nombre)
        .filter(Boolean)
        .join(", ") || "—",
    ]),
    mensajeVacio: "No hay consultas para exportar.",
    horizontal: true,
  });
}

// ─── Componente ────────────────────────────────────────────────────────────────

export default function HistorialPage() {
  const { usuario } = useAuth();
  const [datos, setDatos] = useState<HistorialPaginado | null>(null);
  const [resumen, setResumen] = useState<ResumenHistorial | null>(null);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // filtros: lo que se ve en el formulario; filtrosAplicados: lo que se pidió al servidor
  const [filtros, setFiltros] = useState<FiltrosHistorial>(FILTROS_VACIOS);
  const [filtrosAplicados, setFiltrosAplicados] =
    useState<FiltrosHistorial>(FILTROS_VACIOS);
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0); // sube después de eliminar, para volver a pedir
  const [generandoPDF, setGenerandoPDF] = useState(false);
  const [avisoPDF, setAvisoPDF] = useState<string | null>(null);
  // HU-065: eliminar una consulta del historial
  const [aEliminar, setAEliminar] = useState<Consulta | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [avisoEliminada, setAvisoEliminada] = useState(false);
  // HU-025 CA-2 / HU-024 CA-3: detalle completo de una consulta (preguntas, respuestas, médicos)
  const [detalle, setDetalle] = useState<EstadoDetalle | null>(null);

  // Mejora 3: /historial?consulta=ID abre directamente ese detalle
  // (lo usan los enlaces de "Mi resumen" y del aviso de consulta relacionada)
  useEffect(() => {
    const id = Number(
      new URLSearchParams(window.location.search).get("consulta"),
    );
    if (Number.isInteger(id) && id > 0) verDetalle(id);
  }, []);

  function cerrarDetalle() {
    setDetalle(null);
    // Saca ?consulta=ID de la URL: al recargar no se vuelve a abrir
    if (window.location.search)
      window.history.replaceState(null, "", "/historial");
  }

  // "Mi resumen": de acá salen las especialidades del filtro y el total general
  useEffect(() => {
    triageService
      .obtenerResumen()
      .then(setResumen)
      .catch(() => setResumen(null)); // sin resumen, el filtro de especialidad queda vacío
  }, [recarga]);

  // Espera un momento después del último cambio de filtros y vuelve a la página 1
  useEffect(() => {
    const espera = setTimeout(() => {
      setFiltrosAplicados(filtros);
      setPagina(1);
    }, RETRASO_FILTROS_MS);
    return () => clearTimeout(espera);
  }, [filtros]);

  useEffect(() => {
    let vigente = true; // ignora respuestas viejas si el paciente cambió de página o filtro
    setCargandoLista(true);
    triageService
      .obtenerHistorial(filtrosAplicados, pagina)
      .then((respuesta) => {
        if (!vigente) return;
        // Al eliminar la única consulta de la última página, se vuelve a la anterior
        if (
          respuesta.consultas.length === 0 &&
          pagina > 1 &&
          respuesta.totalPaginas > 0
        ) {
          setPagina(respuesta.totalPaginas);
          return;
        }
        setDatos(respuesta);
        setError(null);
      })
      .catch(() => {
        if (vigente)
          setError("No se pudo cargar el historial. Verifica tu conexión.");
      })
      .finally(() => {
        if (vigente) setCargandoLista(false);
      });
    return () => {
      vigente = false;
    };
  }, [filtrosAplicados, pagina, recarga]);

  const especialidades = useMemo<OpcionEspecialidad[]>(
    () =>
      [...(resumen?.porEspecialidad ?? [])].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, "es"),
      ),
    [resumen],
  );

  const consultasPagina = datos?.consultas ?? [];
  const total = datos?.total ?? 0;
  const totalPaginas = Math.max(1, datos?.totalPaginas ?? 1);
  const paginaActual = Math.min(pagina, totalPaginas);
  const conFiltros = hayFiltrosActivos(filtrosAplicados);
  // Sin filtros y sin resultados: el paciente todavía no tiene consultas
  const sinConsultas = datos !== null && !conFiltros && total === 0;

  function verDetalle(idConsulta: number) {
    setDetalle({ tipo: "cargando" });
    triageService
      .obtenerConsulta(idConsulta)
      .then((consulta) => setDetalle({ tipo: "listo", consulta }))
      .catch((err) =>
        setDetalle({
          tipo: "error",
          mensaje: mensajeDeError(
            err,
            "No se pudo cargar el detalle de la consulta.",
          ),
        }),
      );
  }

  async function handleDescargarPDF() {
    // CA-4: sin consultas no se genera un archivo vacío
    if (total === 0) {
      setAvisoPDF("No hay registros para exportar con los filtros actuales.");
      return;
    }
    setGenerandoPDF(true);
    setAvisoPDF(null);
    try {
      // Mejora 3: el PDF lleva todas las consultas filtradas, no solo la página visible
      const exportado = await triageService.exportarHistorial(filtrosAplicados);
      await descargarHistorialPDF(
        exportado.consultas,
        describirFiltros(filtrosAplicados, especialidades),
      );
      if (exportado.truncado) {
        setAvisoPDF(
          `El PDF incluye las ${exportado.consultas.length} consultas más recientes de ${exportado.total}. Usa los filtros para elegir otro período.`,
        );
      }
    } catch {
      setAvisoPDF("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      setGenerandoPDF(false);
    }
  }

  async function confirmarEliminar() {
    if (!aEliminar) return;
    setEliminando(true);
    setErrorEliminar(null);
    const eliminada = await triageService
      .eliminarConsulta(aEliminar.id_consulta)
      .then(() => true)
      .catch((err) => {
        setErrorEliminar(
          mensajeDeError(
            err,
            "No se pudo eliminar la consulta. Intenta de nuevo.",
          ),
        );
        return false;
      })
      .finally(() => setEliminando(false));

    if (!eliminada) return;
    setAEliminar(null);
    setAvisoEliminada(true);
    setRecarga((n) => n + 1); // vuelve a pedir la página y el resumen
  }

  // Primera carga: esqueleto de toda la página
  if (datos === null && !error) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Navbar />
        <main className="flex-1">
          <EsqueletoPagina />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />

      <main className="flex-1">
        <div className="max-w-2xl mx-auto px-4 py-10">
          <div className="flex items-center justify-between gap-4 mb-8">
            <h1 className="text-2xl font-bold text-primary">Mi Historial</h1>
            <Link
              href="/consulta"
              className="btn-primary text-sm px-4 py-2 whitespace-nowrap"
            >
              Nueva consulta
            </Link>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Sin consultas */}
          {!error && sinConsultas && (
            <div className="text-center py-16">
              <ClipboardList className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 font-medium">
                Aún no tienes consultas
              </p>
              <p className="text-sm text-gray-400 mt-1 mb-6">
                Realiza tu primera consulta para ver el historial aquí.
              </p>
              <Link href="/consulta" className="btn-primary px-6 py-2.5">
                Iniciar consulta
              </Link>
            </div>
          )}

          {datos !== null && !sinConsultas && (
            <>
              {/* Mejora 3: "Mi resumen" (si no carga, la página sigue funcionando sin él) */}
              {resumen && resumen.totalConsultas > 0 && (
                <ResumenSalud resumen={resumen} onVerConsulta={verDetalle} />
              )}

              <HistorialFiltros
                filtros={filtros}
                especialidades={especialidades}
                onChange={(nuevos) => {
                  setFiltros(nuevos);
                  setAvisoPDF(null);
                }}
              />

              <div className="flex items-center justify-between gap-4 mb-3">
                <p className="text-xs text-gray-400">
                  {conFiltros
                    ? `${total} de ${resumen?.totalConsultas ?? total} consultas`
                    : `${total} consultas`}
                  {totalPaginas > 1 &&
                    ` · página ${paginaActual} de ${totalPaginas}`}
                </p>
                {/* HU-064: descarga lo que se ve, con los filtros aplicados */}
                <button
                  type="button"
                  onClick={handleDescargarPDF}
                  disabled={generandoPDF}
                  className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline
                             disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {generandoPDF ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  Descargar PDF
                </button>
              </div>

              {avisoEliminada && (
                <p
                  role="status"
                  className="text-xs text-green-700 bg-green-50 rounded-lg px-3 py-2 mb-3"
                >
                  La consulta se eliminó de tu historial.
                </p>
              )}

              {avisoPDF && (
                <p
                  role="status"
                  className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mb-3"
                >
                  {avisoPDF}
                </p>
              )}

              {/* Sin resultados con los filtros */}
              {!cargandoLista && total === 0 && (
                <div className="text-center py-12">
                  <SearchX className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500 font-medium">
                    No encontramos consultas con ese filtro
                  </p>
                  <button
                    type="button"
                    onClick={() => setFiltros(FILTROS_VACIOS)}
                    className="text-sm text-primary hover:underline mt-2"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}

              {/* Mientras llega otra página u otro filtro, esqueleto en lugar de la lista */}
              {cargandoLista && <EsqueletoFilas filas={4} />}

              <div className={`space-y-3 ${cargandoLista ? "hidden" : ""}`}>
                {consultasPagina.map((consulta) => {
                  const urgencia = consulta.nivel_urgencia;
                  const badge = urgencia ? ETIQUETA_URGENCIA[urgencia] : null;
                  const borde = urgencia
                    ? BORDE_URGENCIA[urgencia]
                    : "border-l-gray-300";
                  const badgeEstado = ETIQUETA_ESTADO[consulta.estado];

                  return (
                    <div
                      key={consulta.id_consulta}
                      className={`card border-l-4 ${borde} p-5`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          {consulta.especialidad_sugerida && (
                            <p className="font-semibold text-gray-900 mb-1">
                              {consulta.especialidad_sugerida.nombre}
                            </p>
                          )}
                          {esCasoComplejo(consulta.motivo_derivacion) && (
                            <p className="text-xs font-medium text-amber-700 mb-1">
                              Derivación automática - caso complejo
                            </p>
                          )}
                          <p className="text-sm text-gray-500 line-clamp-2">
                            {consulta.descripcion_sintomas}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-gray-400">
                            <span className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" />
                              {formatearFecha(consulta.fecha_consulta)}
                            </span>
                            <button
                              type="button"
                              onClick={() => verDetalle(consulta.id_consulta)}
                              className="flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Ver detalle
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2 flex-shrink-0">
                          {badge && (
                            <span className={badge.clases}>{badge.texto}</span>
                          )}
                          {badgeEstado && (
                            <span
                              className={`text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap ${badgeEstado.clases}`}
                            >
                              {badgeEstado.texto}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setErrorEliminar(null);
                              setAvisoEliminada(false);
                              setAEliminar(consulta);
                            }}
                            aria-label="Eliminar consulta del historial"
                            title="Eliminar del historial"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {!cargandoLista && totalPaginas > 1 && (
                <div className="flex items-center justify-center gap-3 mt-6 text-sm text-gray-500">
                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual - 1)}
                    disabled={paginaActual <= 1}
                    aria-label="Página anterior"
                    className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span>
                    Página {paginaActual} de {totalPaginas}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPagina(paginaActual + 1)}
                    disabled={paginaActual >= totalPaginas}
                    aria-label="Página siguiente"
                    className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <Modal
        abierto={detalle !== null}
        titulo="Detalle de la consulta"
        ancho="amplio"
        onCerrar={cerrarDetalle}
      >
        {detalle?.tipo === "cargando" && (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando detalle…
          </p>
        )}
        {detalle?.tipo === "error" && (
          <p
            role="alert"
            className="flex items-center gap-2 py-6 text-sm text-red-600"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {detalle.mensaje}
          </p>
        )}
        {detalle?.tipo === "listo" && (
          <div className="space-y-4">
            {/* Mejora 3: una hoja con la consulta para llevarle al médico */}
            <ResumenParaMedicoPDF
              consulta={detalle.consulta}
              nombrePaciente={usuario?.nombre}
            />
            <DetalleConsulta
              consulta={aDetalle(detalle.consulta)}
              mostrarPaciente={false}
              onVerConsulta={verDetalle}
            />
          </div>
        )}
      </Modal>

      <ConfirmarDialogo
        abierto={aEliminar !== null}
        titulo="Eliminar consulta"
        mensaje={
          <>
            <p>
              La consulta del{" "}
              <span className="font-medium text-gray-800">
                {aEliminar ? formatearFecha(aEliminar.fecha_consulta) : ""}
              </span>{" "}
              dejará de aparecer en tu historial.
            </p>
            <p className="font-medium text-red-700">
              Esta acción no se puede deshacer.
            </p>
          </>
        }
        textoConfirmar="Eliminar"
        tono="peligro"
        cargando={eliminando}
        error={errorEliminar}
        onConfirmar={confirmarEliminar}
        onCancelar={() => setAEliminar(null)}
      />

      <Footer />
    </div>
  );
}
