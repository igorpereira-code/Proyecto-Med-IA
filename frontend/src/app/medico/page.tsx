"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import {
  medicoPanelService,
  PerfilMedico,
  CambiosPerfilMedico,
} from "@/services/medicoPanel.service";
import { mensajeDeError } from "@/lib/errores";
import Navbar from "@/components/layout/Navbar";
import AvatarMedico from "@/components/ui/AvatarMedico";
import FotoPerfilMedico from "@/components/medico/FotoPerfilMedico";
import EstadisticasMedico from "@/components/medico/EstadisticasMedico";
import CompletitudPerfil from "@/components/medico/CompletitudPerfil";
import HorarioSemanal from "@/components/medico/HorarioSemanal";
import AreasAtencion from "@/components/medico/AreasAtencion";
import { IDIOMAS_MEDICO } from "@/lib/horarios";
import {
  Stethoscope,
  Building2,
  MapPin,
  Phone,
  FileText,
  Pencil,
  Lock,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Languages,
  ListChecks,
  CalendarClock,
} from "lucide-react";
import { EsqueletoPagina } from "@/components/ui/Esqueleto";

// Mismas reglas que valida el backend (medico.controller.ts)
const REGEX_TELEFONO = /^\+?[0-9\s-]+$/;
const MIN_DESCRIPCION = 10;
const MAX_DESCRIPCION = 500;
const MIN_TELEFONO = 7;
const MAX_TELEFONO = 15;
const MAX_FORMACION = 200; // Mejora 2
const MAX_EXPERIENCIA = 60;

type Campo = "descripcion" | "telefono" | "formacion" | "experiencia";
type Errores = Partial<Record<Campo, string>>;
type Aviso = { tipo: "exito" | "error"; mensaje: string };

function validar(
  descripcion: string,
  telefono: string,
  formacion: string,
  experiencia: string,
): Errores {
  const errores: Errores = {};
  if (formacion.length > MAX_FORMACION) {
    errores.formacion = `La formación puede tener como máximo ${MAX_FORMACION} caracteres.`;
  }
  const anios = Number(experiencia);
  if (
    experiencia !== "" &&
    (!Number.isInteger(anios) || anios < 0 || anios > MAX_EXPERIENCIA)
  ) {
    errores.experiencia = `Ingresa un número entero de 0 a ${MAX_EXPERIENCIA}.`;
  }
  if (
    descripcion.length < MIN_DESCRIPCION ||
    descripcion.length > MAX_DESCRIPCION
  ) {
    errores.descripcion = `La descripción debe tener entre ${MIN_DESCRIPCION} y ${MAX_DESCRIPCION} caracteres.`;
  }
  if (telefono.length < MIN_TELEFONO || telefono.length > MAX_TELEFONO) {
    errores.telefono = `El teléfono debe tener entre ${MIN_TELEFONO} y ${MAX_TELEFONO} caracteres.`;
  } else if (!REGEX_TELEFONO.test(telefono)) {
    errores.telefono = 'Usa solo números, espacios, guiones y "+".';
  }
  return errores;
}

function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

// ── Piezas de la página ───────────────────────────────────────────────────────

function AvisoMensaje({ aviso }: { aviso: Aviso }) {
  const esExito = aviso.tipo === "exito";
  return (
    <div
      role={esExito ? "status" : "alert"}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
        esExito ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
      }`}
    >
      {esExito ? (
        <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
      ) : (
        <AlertCircle className="w-4 h-4 flex-shrink-0" />
      )}
      {aviso.mensaje}
    </div>
  );
}

function FilaDato({
  icono: Icono,
  etiqueta,
  children,
}: {
  icono: React.ElementType;
  etiqueta: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 py-4 border-b border-gray-50 last:border-0">
      <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
        <Icono className="w-4 h-4 text-gray-500" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-400 mb-0.5">{etiqueta}</p>
        <div className="text-sm font-medium text-gray-800 break-words">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Mismo contenido, sin importar el orden (para detectar cambios en las listas) */
function mismaLista(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** HU-042 / Mejora 2: interruptor accesible (role="switch"): recibiendo pacientes o en pausa */
function InterruptorDisponibilidad({
  disponible,
  cambiando,
  onCambiar,
}: {
  disponible: boolean;
  cambiando: boolean;
  onCambiar: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <p className="text-base font-semibold text-gray-800">
          {disponible ? "Recibiendo pacientes" : "En pausa"}
        </p>
        <p className="text-sm text-gray-500 mt-0.5">
          {disponible
            ? "Apareces en las sugerencias del triage según tu horario de atención."
            : 'Apareces al final de las sugerencias, marcado "En pausa". Úsalo en vacaciones o licencias.'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={disponible}
        aria-label="Recibir pacientes (desactívalo para ponerte en pausa)"
        onClick={onCambiar}
        disabled={cambiando}
        className={`relative inline-flex h-8 w-14 flex-shrink-0 items-center rounded-full transition-colors
                    focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2
                    disabled:opacity-60 disabled:cursor-not-allowed ${
                      disponible ? "bg-green-500" : "bg-gray-300"
                    }`}
      >
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-transform ${
            disponible ? "translate-x-7" : "translate-x-1"
          }`}
        >
          {cambiando && (
            <Loader2 className="w-3.5 h-3.5 text-gray-400 animate-spin" />
          )}
        </span>
      </button>
    </div>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────

export default function MedicoPage() {
  const { usuario, cargando: cargandoAuth, esMedico } = useAuth();
  const router = useRouter();

  const [perfil, setPerfil] = useState<PerfilMedico | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [errorPerfil, setErrorPerfil] = useState<string | null>(null);

  // Disponibilidad (HU-042)
  const [cambiandoDisponibilidad, setCambiandoDisponibilidad] = useState(false);
  const [avisoDisponibilidad, setAvisoDisponibilidad] = useState<Aviso | null>(
    null,
  );

  // Formulario de edición (HU-041)
  const [descripcion, setDescripcion] = useState("");
  const [telefono, setTelefono] = useState("");
  // Mejora 2: perfil profesional
  const [formacion, setFormacion] = useState("");
  const [experiencia, setExperiencia] = useState("");
  const [idiomas, setIdiomas] = useState<string[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [avisoPerfil, setAvisoPerfil] = useState<Aviso | null>(null);

  // Sin sesión → login; con otro rol → inicio
  useEffect(() => {
    if (cargandoAuth) return;
    if (!usuario) router.replace("/login");
    else if (!esMedico) router.replace("/");
  }, [cargandoAuth, usuario, esMedico, router]);

  /** El formulario muestra lo que está guardado */
  const llenarFormulario = useCallback((datos: PerfilMedico) => {
    setDescripcion(datos.descripcion_profesional);
    setTelefono(datos.telefono_contacto);
    setFormacion(datos.formacion ?? "");
    setExperiencia(
      datos.anios_experiencia != null ? String(datos.anios_experiencia) : "",
    );
    setIdiomas(datos.idiomas ?? []);
    setAreas(datos.areas_atencion ?? []);
  }, []);

  const cargarPerfil = useCallback(async () => {
    setCargandoPerfil(true);
    setErrorPerfil(null);
    try {
      const datos = await medicoPanelService.obtenerPerfil();
      setPerfil(datos);
      llenarFormulario(datos);
    } catch (err) {
      setErrorPerfil(
        mensajeDeError(
          err,
          "No se pudo cargar tu perfil de médico. Intenta de nuevo.",
        ),
      );
    } finally {
      setCargandoPerfil(false);
    }
  }, [llenarFormulario]);

  useEffect(() => {
    if (!cargandoAuth && esMedico) cargarPerfil();
  }, [cargandoAuth, esMedico, cargarPerfil]);

  async function handleCambiarDisponibilidad() {
    if (!perfil) return;
    setCambiandoDisponibilidad(true);
    setAvisoDisponibilidad(null);
    try {
      const actualizado = await medicoPanelService.cambiarDisponibilidad(
        !perfil.disponible,
      );
      setPerfil(actualizado);
    } catch (err) {
      setAvisoDisponibilidad({
        tipo: "error",
        mensaje: mensajeDeError(
          err,
          "No se pudo cambiar tu disponibilidad. Intenta de nuevo.",
        ),
      });
    } finally {
      setCambiandoDisponibilidad(false);
    }
  }

  async function handleGuardarPerfil(e: React.FormEvent) {
    e.preventDefault();
    if (!perfil) return;

    const descripcionLimpia = descripcion.trim();
    const telefonoLimpio = telefono.trim();
    const formacionLimpia = formacion.trim();
    const experienciaLimpia = experiencia.trim();
    const nuevosErrores = validar(
      descripcionLimpia,
      telefonoLimpio,
      formacionLimpia,
      experienciaLimpia,
    );
    setErrores(nuevosErrores);
    setAvisoPerfil(null);
    if (Object.keys(nuevosErrores).length > 0) return;

    // Solo se envía lo que cambió
    const cambios: CambiosPerfilMedico = {};
    if (descripcionLimpia !== perfil.descripcion_profesional)
      cambios.descripcion_profesional = descripcionLimpia;
    if (telefonoLimpio !== perfil.telefono_contacto)
      cambios.telefono_contacto = telefonoLimpio;
    // Mejora 2
    if (formacionLimpia !== (perfil.formacion ?? ""))
      cambios.formacion = formacionLimpia || null;
    const anios = experienciaLimpia === "" ? null : Number(experienciaLimpia);
    if (anios !== (perfil.anios_experiencia ?? null))
      cambios.anios_experiencia = anios;
    if (!mismaLista(idiomas, perfil.idiomas ?? [])) cambios.idiomas = idiomas;
    if (!mismaLista(areas, perfil.areas_atencion ?? []))
      cambios.areas_atencion = areas;
    if (Object.keys(cambios).length === 0) {
      setAvisoPerfil({
        tipo: "error",
        mensaje: "No hay cambios para guardar.",
      });
      return;
    }

    setGuardando(true);
    try {
      const actualizado = await medicoPanelService.actualizarPerfil(cambios);
      setPerfil(actualizado);
      llenarFormulario(actualizado);
      setAvisoPerfil({
        tipo: "exito",
        mensaje: "Tu perfil se actualizó correctamente.",
      });
    } catch (err) {
      setAvisoPerfil({
        tipo: "error",
        mensaje: mensajeDeError(
          err,
          "No se pudo guardar tu perfil. Intenta de nuevo.",
        ),
      });
    } finally {
      setGuardando(false);
    }
  }

  // ── Carga / guard ──────────────────────────────────────────────────────────
  if (cargandoAuth || !esMedico || cargandoPerfil) {
    return (
      <>
        <Navbar />
        <main className="flex-1 min-h-[60vh]">
          <EsqueletoPagina />
        </main>
      </>
    );
  }

  if (errorPerfil || !perfil) {
    return (
      <>
        <Navbar />
        <main className="flex-1 bg-gray-50 py-10 px-4">
          <div className="max-w-3xl mx-auto space-y-4">
            <AvisoMensaje
              aviso={{
                tipo: "error",
                mensaje:
                  errorPerfil ?? "No se pudo cargar tu perfil de médico.",
              }}
            />
            <button
              type="button"
              onClick={cargarPerfil}
              className="btn-primary py-2.5 px-6"
            >
              Reintentar
            </button>
          </div>
        </main>
      </>
    );
  }

  const { especialidad, centro_salud: centro } = perfil;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <Navbar />

      <main className="flex-1 bg-gray-50 py-10 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* ── Encabezado ── */}
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Mi Panel</h1>
            <p className="text-sm text-gray-400 mt-1">
              Tu perfil profesional, tu horario y tu disponibilidad para los
              pacientes
            </p>
          </div>

          {/* ── Tarjeta del perfil (HU-040) ── */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="bg-primary px-5 sm:px-8 py-6 sm:py-8 flex items-center gap-4 sm:gap-5">
              <AvatarMedico
                fotoUrl={perfil.foto_url}
                nombre={perfil.usuario.nombre}
                className="w-16 h-16 rounded-2xl border-2 border-white/30"
                sinFoto={
                  <div
                    className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center
                                  text-white text-2xl font-bold select-none flex-shrink-0"
                  >
                    {iniciales(perfil.usuario.nombre)}
                  </div>
                }
              />
              <div className="min-w-0">
                <h2 className="text-white text-xl font-bold break-words">
                  {perfil.usuario.nombre}
                </h2>
                <p className="text-white/70 text-sm break-words">
                  {especialidad.nombre}
                </p>
                <span
                  className={`inline-flex items-center gap-1.5 mt-2 text-xs font-semibold px-3 py-1 rounded-full ${
                    perfil.disponible
                      ? "bg-green-100 text-green-700"
                      : "bg-white/20 text-white"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${perfil.disponible ? "bg-green-500" : "bg-white/70"}`}
                  />
                  {perfil.disponible ? "Recibiendo pacientes" : "En pausa"}
                </span>
              </div>
            </div>

            <div className="px-5 sm:px-8 py-2">
              <FilaDato icono={Stethoscope} etiqueta="Especialidad">
                {especialidad.nombre}
                <p className="text-xs font-normal text-gray-400 mt-0.5">
                  La asigna el administrador. Si no es correcta, comunícate con
                  él.
                </p>
              </FilaDato>
              <FilaDato icono={Building2} etiqueta="Centro de salud">
                {centro.nombre}
              </FilaDato>
              <FilaDato icono={MapPin} etiqueta="Dirección">
                {centro.direccion}
                {centro.zona ? ` — ${centro.zona}` : ""}
              </FilaDato>
              <FilaDato icono={Phone} etiqueta="Teléfono de contacto">
                {perfil.telefono_contacto}
              </FilaDato>
              <FilaDato icono={FileText} etiqueta="Descripción profesional">
                <span className="font-normal text-gray-700 whitespace-pre-line">
                  {perfil.descripcion_profesional}
                </span>
              </FilaDato>
              {/* Mejora 2: perfil profesional y horario */}
              <FilaDato
                icono={GraduationCap}
                etiqueta="Formación y experiencia"
              >
                {perfil.formacion || "Sin completar"}
                {perfil.anios_experiencia != null && (
                  <p className="text-xs font-normal text-gray-500 mt-0.5">
                    {perfil.anios_experiencia}{" "}
                    {perfil.anios_experiencia === 1 ? "año" : "años"} de
                    experiencia
                  </p>
                )}
              </FilaDato>
              <FilaDato icono={Languages} etiqueta="Idiomas">
                {perfil.idiomas?.length
                  ? perfil.idiomas.join(", ")
                  : "Sin completar"}
              </FilaDato>
              <FilaDato icono={ListChecks} etiqueta="Áreas de atención">
                {perfil.areas_atencion?.length
                  ? perfil.areas_atencion.join(", ")
                  : "Sin completar"}
              </FilaDato>
              <FilaDato icono={CalendarClock} etiqueta="Horario de atención">
                {perfil.horario_resumen ?? "Sin horario cargado"}
                {perfil.atencion && (
                  <p className="text-xs font-normal text-gray-500 mt-0.5">
                    {perfil.atencion.texto}
                  </p>
                )}
              </FilaDato>
            </div>
          </div>

          {/* ── ① Completitud y vista previa (Mejora 2) ── */}
          <CompletitudPerfil perfil={perfil} />

          {/* ── ② Editar perfil profesional (HU-041 + Mejora 2) ── */}
          <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
                <Pencil className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-800">
                  Editar perfil profesional
                </h3>
                <p className="text-xs text-gray-400">
                  Lo ven los pacientes en el detalle de tu perfil
                </p>
              </div>
            </div>

            <form
              onSubmit={handleGuardarPerfil}
              noValidate
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="medico-descripcion"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Descripción profesional
                </label>
                <textarea
                  id="medico-descripcion"
                  rows={4}
                  value={descripcion}
                  onChange={(e) => {
                    setDescripcion(e.target.value);
                    setErrores((prev) => ({ ...prev, descripcion: undefined }));
                    setAvisoPerfil(null);
                  }}
                  maxLength={MAX_DESCRIPCION}
                  disabled={guardando}
                  placeholder="Tu experiencia y las áreas que atiendes"
                  aria-invalid={Boolean(errores.descripcion)}
                  className={`input-field resize-none ${errores.descripcion ? "border-red-300 focus:ring-red-400" : ""}`}
                />
                <div className="flex justify-between gap-4 mt-1">
                  <p
                    role={errores.descripcion ? "alert" : undefined}
                    className="text-xs text-red-600"
                  >
                    {errores.descripcion}
                  </p>
                  <p className="text-xs text-gray-400 flex-shrink-0">
                    {descripcion.trim().length} / {MAX_DESCRIPCION}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="medico-telefono"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Teléfono de contacto
                </label>
                <input
                  id="medico-telefono"
                  type="tel"
                  value={telefono}
                  onChange={(e) => {
                    setTelefono(e.target.value);
                    setErrores((prev) => ({ ...prev, telefono: undefined }));
                    setAvisoPerfil(null);
                  }}
                  maxLength={MAX_TELEFONO}
                  disabled={guardando}
                  placeholder="Ej. 70000000"
                  aria-invalid={Boolean(errores.telefono)}
                  className={`input-field ${errores.telefono ? "border-red-300 focus:ring-red-400" : ""}`}
                />
                {errores.telefono && (
                  <p role="alert" className="text-xs text-red-600 mt-1">
                    {errores.telefono}
                  </p>
                )}
              </div>

              {/* Mejora 2: formación, experiencia, idiomas y áreas de atención */}
              <div>
                <label
                  htmlFor="medico-formacion"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Formación{" "}
                  <span className="font-normal text-gray-400">(opcional)</span>
                </label>
                <input
                  id="medico-formacion"
                  type="text"
                  value={formacion}
                  onChange={(e) => {
                    setFormacion(e.target.value);
                    setErrores((prev) => ({ ...prev, formacion: undefined }));
                    setAvisoPerfil(null);
                  }}
                  maxLength={MAX_FORMACION}
                  disabled={guardando}
                  placeholder="Ej. Médico cirujano, con especialidad en Neurología"
                  aria-invalid={Boolean(errores.formacion)}
                  className={`input-field ${errores.formacion ? "border-red-300 focus:ring-red-400" : ""}`}
                />
                {errores.formacion && (
                  <p role="alert" className="text-xs text-red-600 mt-1">
                    {errores.formacion}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="medico-experiencia"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Años de experiencia{" "}
                  <span className="font-normal text-gray-400">(opcional)</span>
                </label>
                <input
                  id="medico-experiencia"
                  type="text"
                  inputMode="numeric"
                  value={experiencia}
                  onChange={(e) => {
                    // Solo dígitos: evita "1e2" o "-3"
                    setExperiencia(
                      e.target.value.replace(/\D/g, "").slice(0, 2),
                    );
                    setErrores((prev) => ({ ...prev, experiencia: undefined }));
                    setAvisoPerfil(null);
                  }}
                  disabled={guardando}
                  placeholder="Ej. 8"
                  aria-invalid={Boolean(errores.experiencia)}
                  className={`input-field max-w-[8rem] ${errores.experiencia ? "border-red-300 focus:ring-red-400" : ""}`}
                />
                {errores.experiencia && (
                  <p role="alert" className="text-xs text-red-600 mt-1">
                    {errores.experiencia}
                  </p>
                )}
              </div>

              <fieldset>
                <legend className="block text-sm font-medium text-gray-700 mb-1.5">
                  Idiomas en los que atiendes
                </legend>
                <div className="flex flex-wrap gap-2">
                  {IDIOMAS_MEDICO.map((idioma) => {
                    const elegido = idiomas.includes(idioma);
                    return (
                      <button
                        key={idioma}
                        type="button"
                        aria-pressed={elegido}
                        disabled={guardando}
                        onClick={() => {
                          setIdiomas((prev) =>
                            elegido
                              ? prev.filter((i) => i !== idioma)
                              : [...prev, idioma],
                          );
                          setAvisoPerfil(null);
                        }}
                        className={`text-sm px-3.5 py-1.5 rounded-full border transition-colors ${
                          elegido
                            ? "bg-primary border-primary text-white"
                            : "border-gray-300 text-gray-700 hover:border-primary/50"
                        }`}
                      >
                        {idioma}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <label
                  htmlFor="medico-areas"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Áreas de atención
                </label>
                <AreasAtencion
                  areas={areas}
                  onChange={(nuevas) => {
                    setAreas(nuevas);
                    setAvisoPerfil(null);
                  }}
                  disabled={guardando}
                />
              </div>

              {avisoPerfil && <AvisoMensaje aviso={avisoPerfil} />}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={guardando}
                  className="btn-primary flex items-center gap-2 py-2.5 px-6"
                >
                  {guardando && <Loader2 className="w-4 h-4 animate-spin" />}
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>

          {/* ── Foto de perfil (HU-060) ── */}
          <FotoPerfilMedico perfil={perfil} onActualizado={setPerfil} />

          {/* ── ③ Horario de atención (Mejora 2) ── */}
          <HorarioSemanal perfil={perfil} onActualizado={setPerfil} />

          {/* ── ④ Recibiendo pacientes / En pausa (HU-042, Mejora 2) ── */}
          <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-8 space-y-4">
            <InterruptorDisponibilidad
              disponible={perfil.disponible}
              cambiando={cambiandoDisponibilidad}
              onCambiar={handleCambiarDisponibilidad}
            />
            {avisoDisponibilidad && (
              <AvisoMensaje aviso={avisoDisponibilidad} />
            )}
          </div>

          {/* ── ⑤ Mis derivaciones (HU-061, Mejora 2) ── */}
          <EstadisticasMedico />

          {/* ── Contraseña (HU-043: se cambia desde Mi Perfil) ── */}
          <Link
            href="/perfil"
            className="bg-white rounded-2xl border border-gray-100 p-5 sm:px-8 flex items-center gap-3
                       hover:border-primary/30 hover:shadow-sm transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
              <Lock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-800">
                Cambiar contraseña
              </p>
              <p className="text-xs text-gray-400">
                Desde Mi Perfil, confirmando tu contraseña actual
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
          </Link>
        </div>
      </main>
    </>
  );
}
