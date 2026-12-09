import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import { Prisma, NivelUrgencia } from "@prisma/client";
import prisma from "../../config/prisma";
import { badRequest, conflict, notFound } from "../../errors/AppError";
import {
  SALT_ROUNDS,
  LONGITUD_PASSWORD_TEMPORAL,
  MIN_AREAS_PERFIL_COMPLETO,
  DIAS_ROTACION_SUGERENCIAS,
  DIAS_ATENCION_URGENCIA_MEDIA,
  SEMANAS_ESTADISTICAS_MEDICO,
} from "../../constants";
import {
  getTodayRange,
  formatearFechaLocal,
  RangoFechas,
} from "../../shared/fechas";
import { enviarCorreo } from "../../shared/correo";
import { plantillaCorreo } from "../../shared/plantillaCorreo";
import {
  Atencion,
  BloqueHorario,
  Momento,
  ahoraEnBolivia,
  estadoAtencion,
  resumirHorario,
} from "../../shared/horarios";

/** Mejora 2: solo los bloques vigentes del horario semanal, en orden */
export const HORARIOS_ACTIVOS = {
  where: { activo: true },
  orderBy: [{ dia_semana: "asc" }, { hora_inicio: "asc" }],
  select: { dia_semana: true, hora_inicio: true, hora_fin: true },
} satisfies Prisma.HorarioAtencionFindManyArgs;

const INCLUDE_MEDICO = {
  usuario: { select: { nombre: true } },
  especialidad: true,
  centro_salud: true,
  horarios: HORARIOS_ACTIVOS,
} as const;

// Vista del administrador: incluye correo y estado de la cuenta (nunca el password_hash).
// La foto (HU-060) no se envía: el panel no la muestra y cada una pesa hasta 64 KB.
const SELECT_MEDICO_ADMIN = {
  id_medico: true,
  id_usuario: true,
  id_especialidad: true,
  id_centro_salud: true,
  descripcion_profesional: true,
  telefono_contacto: true,
  disponible: true,
  created_at: true,
  formacion: true,
  anios_experiencia: true,
  idiomas: true,
  areas_atencion: true,
  usuario: {
    select: { id_usuario: true, nombre: true, correo: true, activo: true },
  },
  especialidad: true,
  centro_salud: true,
  horarios: HORARIOS_ACTIVOS,
} satisfies Prisma.MedicoSelect;

// ─── Atención, completitud y orden de los médicos (Mejora 2) ──────────────────

/**
 * Agrega el estado de atención calculado al responder ("Atiende ahora", "Hoy desde las 15:00"),
 * así siempre está actualizado (HU-058 CA-4), y el resumen de su horario.
 */
export function conAtencion<
  T extends { disponible: boolean; horarios: BloqueHorario[] },
>(medico: T, ahora: Momento = ahoraEnBolivia()) {
  return {
    ...medico,
    atencion: estadoAtencion(medico.horarios, medico.disponible, ahora),
    horario_resumen: resumirHorario(medico.horarios),
  };
}

/** La consulta con el estado de atención de cada médico sugerido */
export function conAtencionSugeridos<
  T extends {
    medicos_sugeridos: {
      medico: { disponible: boolean; horarios: BloqueHorario[] };
    }[];
  },
>(consulta: T) {
  const ahora = ahoraEnBolivia();
  return {
    ...consulta,
    medicos_sugeridos: consulta.medicos_sugeridos.map((sugerido) => ({
      ...sugerido,
      medico: conAtencion(sugerido.medico, ahora),
    })),
  };
}

interface DatosCompletitud {
  tieneFoto: boolean;
  descripcion_profesional: string;
  formacion: string | null;
  anios_experiencia: number | null;
  idiomas: string[];
  areas_atencion: string[];
  horarios: BloqueHorario[];
}

/** Cuánto le falta al médico para tener el perfil completo y qué es */
export function completitudPerfil(medico: DatosCompletitud) {
  const requisitos: [string, boolean][] = [
    ["Foto de perfil", medico.tieneFoto],
    ["Descripción profesional", medico.descripcion_profesional.trim() !== ""],
    ["Formación", Boolean(medico.formacion?.trim())],
    ["Años de experiencia", medico.anios_experiencia !== null],
    ["Idiomas", medico.idiomas.length > 0],
    [
      `Al menos ${MIN_AREAS_PERFIL_COMPLETO} áreas de atención`,
      medico.areas_atencion.length >= MIN_AREAS_PERFIL_COMPLETO,
    ],
    ["Horario de atención", medico.horarios.length > 0],
  ];
  const cumplidos = requisitos.filter(([, cumple]) => cumple).length;
  return {
    porcentaje: Math.round((cumplidos / requisitos.length) * 100),
    pendientes: requisitos
      .filter(([, cumple]) => !cumple)
      .map(([nombre]) => nombre),
  };
}

type MedicoConPerfil = Prisma.MedicoGetPayload<{
  include: typeof INCLUDE_MEDICO;
}>;

/** Lo que recibe el panel del médico: su perfil, su estado de atención y su completitud */
function presentarPerfil(medico: MedicoConPerfil) {
  return {
    ...conAtencion(medico),
    completitud: completitudPerfil({
      ...medico,
      tieneFoto: Boolean(medico.foto_url),
    }),
  };
}

/** Un candidato a sugerencia, con lo necesario para ordenarlo */
export interface CandidatoSugerencia {
  id_medico: number;
  disponible: boolean;
  horarios: BloqueHorario[];
  usuario: { nombre: string };
}

/** Sugerencias recientes de un médico: en total y como primera opción */
export interface SugerenciasRecientes {
  total: number;
  primeras: number;
}

/**
 * Cuántas veces fue sugerido cada médico en los últimos días (rotación justa).
 * También cuenta las veces que fue el primero: si la especialidad tiene 5 médicos o menos,
 * todos salen siempre y el total empata, así que el primer lugar se alterna con este dato.
 */
export async function contarSugerenciasRecientes(
  idsMedicos: number[],
): Promise<Map<number, SugerenciasRecientes>> {
  const conteo = new Map<number, SugerenciasRecientes>();
  if (idsMedicos.length === 0) return conteo;
  const desde = new Date();
  desde.setDate(desde.getDate() - DIAS_ROTACION_SUGERENCIAS);

  const grupos = await prisma.medicoSugerido.groupBy({
    by: ["id_medico", "orden_sugerencia"],
    where: {
      id_medico: { in: idsMedicos },
      consulta: { fecha_consulta: { gte: desde } },
    },
    _count: { _all: true },
  });
  for (const g of grupos) {
    const actual = conteo.get(g.id_medico) ?? { total: 0, primeras: 0 };
    actual.total += g._count._all;
    if (g.orden_sugerencia === 1) actual.primeras += g._count._all;
    conteo.set(g.id_medico, actual);
  }
  return conteo;
}

/**
 * Grupo según cuándo atiende y la urgencia: se ordena por grupo y no por minutos exactos,
 * para que dentro de cada grupo pese la afinidad. Sin urgencia (especialidades alternativas),
 * todos van en un solo grupo.
 */
function grupoSegunUrgencia(
  atencion: Atencion,
  nivelUrgencia: NivelUrgencia | null,
): number {
  if (nivelUrgencia === "alto" || nivelUrgencia === "emergencia") {
    if (atencion.estado === "atiende_ahora") return 0;
    return atencion.estado === "atiende_hoy" ? 1 : 2;
  }
  if (nivelUrgencia === "medio") {
    const limite = DIAS_ATENCION_URGENCIA_MEDIA * 24 * 60;
    return (atencion.minutosHasta ?? Infinity) <= limite ? 0 : 1;
  }
  return 0;
}

/**
 * Regla única para ordenar médicos (HU-058):
 * ① al final, los que están en pausa o sin horario; ② grupo de horario según la urgencia;
 * ③ más afinidad con los síntomas; ④ menos sugerencias recientes y, si empatan, menos veces
 * como primera opción (rotación justa); ⑤ atiende antes y, por último, el nombre.
 */
export function ordenarMedicos<T extends CandidatoSugerencia>(
  candidatos: T[],
  opciones: {
    nivelUrgencia: NivelUrgencia | null;
    ahora: Momento;
    afinidad?: Map<number, number>;
    sugerenciasRecientes: Map<number, SugerenciasRecientes>;
  },
): T[] {
  const claves = new Map(
    candidatos.map((medico) => {
      const atencion = estadoAtencion(
        medico.horarios,
        medico.disponible,
        opciones.ahora,
      );
      const recientes = opciones.sugerenciasRecientes.get(medico.id_medico);
      return [
        medico.id_medico,
        {
          sinAtencion: atencion.minutosHasta === null ? 1 : 0,
          grupo: grupoSegunUrgencia(atencion, opciones.nivelUrgencia),
          afinidad: opciones.afinidad?.get(medico.id_medico) ?? 0,
          recientes: recientes?.total ?? 0,
          primeras: recientes?.primeras ?? 0,
          minutosHasta: atencion.minutosHasta ?? Infinity,
        },
      ];
    }),
  );

  return [...candidatos].sort((a, b) => {
    const ka = claves.get(a.id_medico)!;
    const kb = claves.get(b.id_medico)!;
    return (
      ka.sinAtencion - kb.sinAtencion ||
      ka.grupo - kb.grupo ||
      kb.afinidad - ka.afinidad ||
      ka.recientes - kb.recientes ||
      ka.primeras - kb.primeras ||
      (ka.minutosHasta === kb.minutosHasta
        ? 0
        : ka.minutosHasta < kb.minutosHasta
          ? -1
          : 1) ||
      a.usuario.nombre.localeCompare(b.usuario.nombre)
    );
  });
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface DatosNuevoMedico {
  nombre: string;
  correo: string;
  id_especialidad: number;
  id_centro_salud: number;
  descripcion_profesional: string;
  telefono_contacto: string;
}

export type CambiosMedico = Partial<DatosNuevoMedico>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Sin caracteres ambiguos (0/O, 1/l/I) para que el admin pueda dictarla sin errores
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const DIGITOS = "23456789";

/** Contraseña temporal aleatoria que cumple la regla del sistema (letras y números). */
function generarPasswordTemporal(): string {
  const caracteres = [
    LETRAS[randomInt(LETRAS.length)],
    DIGITOS[randomInt(DIGITOS.length)],
  ];
  const alfabeto = LETRAS + DIGITOS;
  while (caracteres.length < LONGITUD_PASSWORD_TEMPORAL) {
    caracteres.push(alfabeto[randomInt(alfabeto.length)]);
  }
  // Mezcla Fisher-Yates para que la letra y el dígito garantizados no queden siempre al inicio
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join("");
}

type MedicoAdmin = Prisma.MedicoGetPayload<{
  select: typeof SELECT_MEDICO_ADMIN;
}>;

/**
 * Mejora 2: el panel del administrador muestra el resumen del horario y la completitud del perfil.
 * La foto no se trae (pesa): solo se pregunta qué médicos la tienen.
 */
async function presentarMedicosAdmin(medicos: MedicoAdmin[]) {
  const conFoto = await prisma.medico.findMany({
    where: {
      id_medico: { in: medicos.map((m) => m.id_medico) },
      foto_url: { not: null },
    },
    select: { id_medico: true },
  });
  const idsConFoto = new Set(conFoto.map((m) => m.id_medico));

  return medicos.map((medico) => ({
    ...medico,
    horario_resumen: resumirHorario(medico.horarios),
    completitud: completitudPerfil({
      ...medico,
      tieneFoto: idsConFoto.has(medico.id_medico),
    }),
  }));
}

async function obtenerMedicoAdmin(idMedico: number) {
  const medico = await prisma.medico.findUnique({
    where: { id_medico: idMedico },
    select: SELECT_MEDICO_ADMIN,
  });
  if (!medico) throw notFound("Médico");
  const [presentado] = await presentarMedicosAdmin([medico]);
  return presentado;
}

async function validarEspecialidadActiva(idEspecialidad: number) {
  const especialidad = await prisma.especialidad.findUnique({
    where: { id_especialidad: idEspecialidad },
  });
  if (!especialidad || !especialidad.activo) {
    throw badRequest(
      "La especialidad seleccionada no existe o está desactivada",
    );
  }
}

async function validarCentroActivo(idCentro: number) {
  const centro = await prisma.centroSalud.findUnique({
    where: { id_centro_salud: idCentro },
  });
  if (!centro || !centro.activo) {
    throw badRequest(
      "El centro de salud seleccionado no existe o está desactivado",
    );
  }
}

async function validarCorreoLibre(correo: string, idUsuarioActual?: number) {
  const existente = await prisma.usuario.findUnique({ where: { correo } });
  if (existente && existente.id_usuario !== idUsuarioActual) {
    throw conflict("Ya existe una cuenta registrada con ese correo");
  }
}

// ─── Consultas públicas y del propio médico ───────────────────────────────────

export interface CambiosPerfilMedico {
  descripcion_profesional?: string;
  telefono_contacto?: string;
  formacion?: string | null; // Mejora 2: null la quita
  anios_experiencia?: number | null;
  idiomas?: string[];
  areas_atencion?: string[];
}

/**
 * HU-057: médicos de una especialidad alternativa. Mejora 2: los que están en pausa
 * o sin horario ya no se ocultan: aparecen al final con su estado (misma regla que el triage,
 * sin afinidad porque aquí no hay síntomas que comparar).
 */
export async function getMedicosPorEspecialidad(idEspecialidad: number) {
  const medicos = await prisma.medico.findMany({
    // Una cuenta desactivada no debe ofrecerse aunque haya quedado marcada como disponible
    where: {
      id_especialidad: idEspecialidad,
      usuario: { activo: true },
      centro_salud: { activo: true },
    },
    include: INCLUDE_MEDICO,
  });
  const ahora = ahoraEnBolivia();
  const ordenados = ordenarMedicos(medicos, {
    nivelUrgencia: null,
    ahora,
    sugerenciasRecientes: await contarSugerenciasRecientes(
      medicos.map((m) => m.id_medico),
    ),
  });
  return ordenados.map((medico) => conAtencion(medico, ahora));
}

/** HU-059: detalle público de un médico. Solo médicos con la cuenta activa. */
export async function getDetalleMedico(idMedico: number) {
  const medico = await prisma.medico.findFirst({
    where: { id_medico: idMedico, usuario: { activo: true } },
    include: INCLUDE_MEDICO,
  });
  if (!medico) throw notFound("Médico");
  return conAtencion(medico);
}

async function buscarPerfilMedico(idUsuario: number) {
  const medico = await prisma.medico.findUnique({
    where: { id_usuario: idUsuario },
    include: INCLUDE_MEDICO,
  });
  if (!medico) throw notFound("Perfil de médico");
  return medico;
}

export async function getPerfilMedico(idUsuario: number) {
  return presentarPerfil(await buscarPerfilMedico(idUsuario));
}

/**
 * HU-041: el médico edita su descripción, su teléfono y (Mejora 2) su formación, experiencia,
 * idiomas y áreas de atención. La especialidad la asigna el administrador.
 */
export async function actualizarPerfilMedico(
  idUsuario: number,
  cambios: CambiosPerfilMedico,
) {
  await buscarPerfilMedico(idUsuario); // 404 claro si la cuenta no tiene perfil de médico
  const medico = await prisma.medico.update({
    where: { id_usuario: idUsuario },
    data: cambios,
    include: INCLUDE_MEDICO,
  });
  return presentarPerfil(medico);
}

/**
 * HU-042 / Mejora 2: "disponible" ahora significa "no está en pausa" (vacaciones o licencia).
 * En pausa sigue apareciendo en las sugerencias, pero al final y con su estado.
 */
export async function cambiarDisponibilidad(
  idUsuario: number,
  disponible: boolean,
) {
  await buscarPerfilMedico(idUsuario);
  const medico = await prisma.medico.update({
    where: { id_usuario: idUsuario },
    data: { disponible },
    include: INCLUDE_MEDICO,
  });
  return presentarPerfil(medico);
}

/** HU-060: guarda la foto ya recortada (data URL) o la quita con `null` */
export async function actualizarFotoMedico(
  idUsuario: number,
  fotoUrl: string | null,
) {
  await buscarPerfilMedico(idUsuario);
  const medico = await prisma.medico.update({
    where: { id_usuario: idUsuario },
    data: { foto_url: fotoUrl },
    include: INCLUDE_MEDICO,
  });
  return presentarPerfil(medico);
}

/** Mejora 2: el horario semanal vigente del médico */
export async function getHorariosMedico(idUsuario: number) {
  const medico = await buscarPerfilMedico(idUsuario);
  return medico.horarios;
}

/**
 * Mejora 2: reemplaza el horario semanal. Nada se borra (regla del proyecto):
 * los bloques actuales quedan con activo = false y se crean los nuevos, todo en una transacción.
 */
export async function reemplazarHorariosMedico(
  idUsuario: number,
  bloques: BloqueHorario[],
) {
  const { id_medico } = await buscarPerfilMedico(idUsuario);
  await prisma.$transaction([
    prisma.horarioAtencion.updateMany({
      where: { id_medico, activo: true },
      data: { activo: false },
    }),
    prisma.horarioAtencion.createMany({
      data: bloques.map((b) => ({ id_medico, ...b })),
    }),
  ]);
  return getPerfilMedico(idUsuario);
}

/** HU-061: cuántas veces fue sugerido en el período, y el mes actual frente al anterior (CA-4) */
export async function getEstadisticasMedico(
  idUsuario: number,
  periodo: RangoFechas,
) {
  const medico = await prisma.medico.findUnique({
    where: { id_usuario: idUsuario },
    select: { id_medico: true },
  });
  if (!medico) throw notFound("Perfil de médico");

  const { start: hoy, end: manana } = getTodayRange();
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const inicioMesAnterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1); // enero → diciembre del año anterior

  const contar = (fecha: RangoFechas) =>
    prisma.medicoSugerido.count({
      where: {
        id_medico: medico.id_medico,
        consulta: { fecha_consulta: fecha },
      },
    });

  // Mejora 2: el detalle de cada derivación del período y de las últimas semanas
  const inicioSemanas = new Date(manana);
  inicioSemanas.setDate(
    inicioSemanas.getDate() - SEMANAS_ESTADISTICAS_MEDICO * 7,
  );

  const [total, mesActual, mesAnterior, delPeriodo, recientes] =
    await Promise.all([
      contar(periodo),
      contar({ gte: inicioMes, lt: manana }),
      contar({ gte: inicioMesAnterior, lt: inicioMes }),
      prisma.medicoSugerido.findMany({
        where: {
          id_medico: medico.id_medico,
          consulta: { fecha_consulta: periodo },
        },
        select: {
          orden_sugerencia: true,
          areas_coincidentes: true,
          consulta: { select: { nivel_urgencia: true } },
        },
      }),
      prisma.medicoSugerido.findMany({
        where: {
          id_medico: medico.id_medico,
          consulta: { fecha_consulta: { gte: inicioSemanas, lt: manana } },
        },
        select: { consulta: { select: { fecha_consulta: true } } },
      }),
    ]);

  return {
    total,
    mesActual,
    mesAnterior,
    porSemana: derivacionesPorSemana(
      recientes.map((r) => r.consulta.fecha_consulta),
      inicioSemanas,
    ),
    porUrgencia: derivacionesPorUrgencia(
      delPeriodo.map((d) => d.consulta.nivel_urgencia),
    ),
    primeraOpcion: delPeriodo.filter((d) => d.orden_sugerencia === 1).length,
    conAfinidad: resumirAfinidad(delPeriodo.map((d) => d.areas_coincidentes)),
  };
}

const MAX_AREAS_DESTACADAS = 3;

/** Mejora 2: derivaciones de cada una de las últimas semanas, de la más antigua a la actual */
function derivacionesPorSemana(fechas: Date[], inicio: Date) {
  return Array.from({ length: SEMANAS_ESTADISTICAS_MEDICO }, (_, i) => {
    const desde = new Date(inicio);
    desde.setDate(desde.getDate() + i * 7);
    const hasta = new Date(desde);
    hasta.setDate(hasta.getDate() + 7);
    return {
      desde: formatearFechaLocal(desde),
      total: fechas.filter((f) => f >= desde && f < hasta).length,
    };
  });
}

function derivacionesPorUrgencia(niveles: (NivelUrgencia | null)[]) {
  const conteo: Record<NivelUrgencia, number> = {
    bajo: 0,
    medio: 0,
    alto: 0,
    emergencia: 0,
  };
  for (const nivel of niveles) if (nivel) conteo[nivel]++;
  return conteo;
}

/** En cuántas derivaciones coincidieron sus áreas de atención y cuáles más */
function resumirAfinidad(coincidencias: string[][]) {
  const conAreas = coincidencias.filter((areas) => areas.length > 0);
  const veces = new Map<string, number>();
  for (const area of conAreas.flat())
    veces.set(area, (veces.get(area) ?? 0) + 1);

  return {
    cantidad: conAreas.length,
    porcentaje: coincidencias.length
      ? Math.round((conAreas.length / coincidencias.length) * 100)
      : 0,
    areas: [...veces]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_AREAS_DESTACADAS)
      .map(([area, cantidad]) => ({ area, cantidad })),
  };
}

// ─── Gestión por el administrador (HU-018 a HU-021) ───────────────────────────

export async function listarMedicos() {
  const medicos = await prisma.medico.findMany({
    select: SELECT_MEDICO_ADMIN,
    orderBy: { usuario: { nombre: "asc" } },
  });
  return presentarMedicosAdmin(medicos);
}

export async function listarCentrosSalud() {
  return prisma.centroSalud.findMany({
    where: { activo: true },
    orderBy: { nombre: "asc" },
    select: {
      id_centro_salud: true,
      nombre: true,
      direccion: true,
      zona: true,
    },
  });
}

/**
 * HU-018 CA-3: correo de bienvenida al médico con sus datos de acceso. Devuelve si se pudo enviar.
 * El botón abre el login con un mensaje para médicos y su correo ya cargado.
 */
function enviarCredenciales(
  usuario: { id_usuario: number; nombre: string; correo: string },
  passwordTemporal: string,
  perfil: { especialidad: string; centro: string },
): Promise<boolean> {
  const urlFrontend = process.env.FRONTEND_URL ?? "http://localhost:3000";
  const enlace = `${urlFrontend}/login?bienvenida=medico&correo=${encodeURIComponent(usuario.correo)}`;

  const html = plantillaCorreo({
    titulo: "¡Bienvenido a Med-IA!",
    saludo: `Hola, ${usuario.nombre}:`,
    parrafos: [
      "Un administrador de Med-IA creó tu cuenta de médico. Desde ahora, los pacientes que usen el triage podrán verte entre los especialistas sugeridos.",
      "En tu panel vas a poder completar tu perfil y tu foto, indicar si estás disponible y ver cuántas derivaciones recibiste.",
      'Para entrar, abre el botón de abajo e inicia sesión con tu correo y la contraseña temporal. Si tu correo es de Google, también puedes usar "Continuar con Google".',
    ],
    detalles: [
      { etiqueta: "Rol", valor: "Médico" },
      { etiqueta: "Especialidad", valor: perfil.especialidad },
      { etiqueta: "Centro de salud", valor: perfil.centro },
      { etiqueta: "Correo", valor: usuario.correo },
      { etiqueta: "Contraseña temporal", valor: passwordTemporal },
    ],
    boton: { texto: "Entrar a Med-IA", url: enlace },
    aviso:
      'Por seguridad, cambia la contraseña temporal desde "Mi perfil" la primera vez que ingreses.',
    nota: "Si no esperabas este correo, ignóralo o avísale al administrador de Med-IA.",
  });
  return enviarCorreo({
    para: usuario.correo,
    asunto: "Bienvenido a Med-IA: tu cuenta de médico está lista",
    html,
    tipo: "credenciales_medico",
    idUsuario: usuario.id_usuario,
  });
}

/**
 * HU-018: crea la cuenta del médico (rol "medico") y su perfil en una sola operación.
 * Las credenciales se envían por correo (CA-3) y la contraseña temporal también se devuelve
 * una única vez, por si el correo no llega y el administrador debe entregarla en persona.
 */
export async function crearMedico(datos: DatosNuevoMedico) {
  await validarCorreoLibre(datos.correo);
  await validarEspecialidadActiva(datos.id_especialidad);
  await validarCentroActivo(datos.id_centro_salud);

  const passwordTemporal = generarPasswordTemporal();
  const passwordHash = await bcrypt.hash(passwordTemporal, SALT_ROUNDS);

  const usuario = await prisma.usuario.create({
    data: {
      nombre: datos.nombre,
      correo: datos.correo,
      password_hash: passwordHash,
      rol: "medico",
      medico: {
        create: {
          id_especialidad: datos.id_especialidad,
          id_centro_salud: datos.id_centro_salud,
          descripcion_profesional: datos.descripcion_profesional,
          telefono_contacto: datos.telefono_contacto,
          disponible: true, // CA-5: estado inicial "Disponible"
        },
      },
    },
    include: { medico: true },
  });

  const medico = await obtenerMedicoAdmin(usuario.medico!.id_medico);
  const correoEnviado = await enviarCredenciales(usuario, passwordTemporal, {
    especialidad: medico.especialidad.nombre,
    centro: medico.centro_salud.nombre,
  });
  return { medico, passwordTemporal, correoEnviado };
}

/** HU-019: edita datos personales, de contacto y la especialidad del médico. */
export async function actualizarMedico(
  idMedico: number,
  cambios: CambiosMedico,
) {
  const actual = await obtenerMedicoAdmin(idMedico);

  if (cambios.correo !== undefined)
    await validarCorreoLibre(cambios.correo, actual.usuario.id_usuario);
  if (cambios.id_especialidad !== undefined)
    await validarEspecialidadActiva(cambios.id_especialidad);
  if (cambios.id_centro_salud !== undefined)
    await validarCentroActivo(cambios.id_centro_salud);

  const { nombre, correo, ...datosMedico } = cambios;

  await prisma.$transaction([
    prisma.usuario.update({
      where: { id_usuario: actual.usuario.id_usuario },
      data: { nombre, correo },
    }),
    prisma.medico.update({
      where: { id_medico: idMedico },
      data: datosMedico,
    }),
  ]);

  return obtenerMedicoAdmin(idMedico);
}

/**
 * HU-020: desactivar bloquea el acceso del médico y lo saca de las sugerencias.
 * Reactivar lo devuelve a "Disponible" (CA-3). El historial de consultas no se toca (CA-4).
 */
export async function cambiarEstadoMedico(idMedico: number, activo: boolean) {
  const actual = await obtenerMedicoAdmin(idMedico);

  await prisma.$transaction([
    prisma.usuario.update({
      where: { id_usuario: actual.usuario.id_usuario },
      data: { activo },
    }),
    prisma.medico.update({
      where: { id_medico: idMedico },
      data: { disponible: activo },
    }),
  ]);

  return obtenerMedicoAdmin(idMedico);
}
