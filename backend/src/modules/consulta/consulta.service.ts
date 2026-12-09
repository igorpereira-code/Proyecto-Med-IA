import { Prisma, EstadoConsulta, NivelUrgencia } from "@prisma/client";
import prisma from "../../config/prisma";
import { badRequest, conflict, notFound } from "../../errors/AppError";
import { getTodayRange, RangoFechas } from "../../shared/fechas";
import {
  MAX_CONSULTAS_HISTORIAL_EXPORTACION,
  MESES_RESUMEN_URGENCIAS,
  DIAS_VENTANA_RECURRENCIA,
  MIN_CONSULTAS_RECURRENCIA,
} from "../../constants";
import { notificarConsultaCompletada } from "../notificacion/notificacion.service";
import {
  analizarConversacion,
  aplicarAnalisis,
  borrarRondasDesde,
  conversacionDe,
  validarRespuestaSegunTipo,
} from "./triage.service";
import { calcularEdad } from "../../shared/fechas"; // Mejora 1
import {
  HORARIOS_ACTIVOS,
  conAtencionSugeridos,
} from "../medico/medico.service"; // Mejora 2

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface ContextoConsulta {
  idPaciente?: number;
  sesionAnonimo?: string;
  ip: string;
  edad?: number; // Mejora 1: la que indicó el paciente al iniciar (opcional)
}

export interface Solicitante {
  idPaciente?: number;
  sesionAnonimo: string;
}

export interface RespuestaRonda {
  id_pr: number;
  respuesta: string;
}
/** Filtros del historial del paciente (Mejora 3). Los vacíos no filtran. */
export interface FiltrosHistorial {
  fecha: RangoFechas;
  idEspecialidad?: number;
  urgencia?: NivelUrgencia;
  estado?: EstadoConsulta;
}
/** Lo mínimo para mostrar y abrir una consulta vinculada (Mejora 3) */
export const SELECT_CONSULTA_VINCULADA = {
  id_consulta: true,
  fecha_consulta: true,
  nivel_urgencia: true,
  estado: true,
  oculta_paciente: true,
  especialidad_sugerida: { select: { nombre: true } },
} satisfies Prisma.ConsultaSelect;

const INCLUDE_CONSULTA_COMPLETA = {
  especialidad_sugerida: true,
  // Mejora 3: la consulta anterior con la que la IA la relacionó y las que vinieron después
  consulta_relacionada: { select: SELECT_CONSULTA_VINCULADA },
  consultas_posteriores: {
    where: { oculta_paciente: false }, // HU-065 CA-4
    orderBy: { fecha_consulta: "asc" },
    select: SELECT_CONSULTA_VINCULADA,
  },
  sintomas_extraidos: { orderBy: { relevancia: "desc" } },
  rondas: {
    orderBy: { numero_ronda: "asc" },
    include: { preguntas: { orderBy: { orden: "asc" } } },
  },
  medicos_sugeridos: {
    orderBy: { orden_sugerencia: "asc" },
    include: {
      medico: {
        include: {
          usuario: { select: { nombre: true } },
          especialidad: true,
          centro_salud: true,
          horarios: HORARIOS_ACTIVOS, // Mejora 2
        },
      },
    },
  },
} satisfies Prisma.ConsultaInclude;

const INCLUDE_RONDAS = {
  rondas: {
    orderBy: { numero_ronda: "asc" },
    include: { preguntas: { orderBy: { orden: "asc" } } },
  },
} satisfies Prisma.ConsultaInclude;

// HU-052: se puede reiniciar mientras la consulta no terminó
const ESTADOS_REINICIABLES: EstadoConsulta[] = [
  "esperando_respuestas",
  "esperando_confirmacion",
];

// ─── Funciones públicas del módulo ────────────────────────────────────────────

export async function getIdPacientePorUsuario(
  idUsuario: number,
): Promise<number | undefined> {
  const paciente = await prisma.paciente.findUnique({
    where: { id_usuario: idUsuario },
  });
  return paciente?.id_paciente;
}

export async function crearConsulta(
  descripcionSintomas: string,
  contexto: ContextoConsulta,
) {
  if (!contexto.idPaciente && !contexto.sesionAnonimo) {
    throw badRequest("No se pudo identificar la sesión del paciente");
  }

  const consulta = await prisma.consulta.create({
    data: {
      id_paciente: contexto.idPaciente,
      sesion_anonimo: contexto.sesionAnonimo,
      descripcion_sintomas: descripcionSintomas,
      edad_paciente: await resolverEdad(contexto),
      estado: "en_proceso",
    },
  });

  let completada: boolean;
  try {
    const analisis = await analizarConversacion(
      consulta,
      conversacionDe(descripcionSintomas, []),
    );
    completada = await aplicarAnalisis(consulta.id_consulta, 0, analisis);
  } catch (error) {
    // Si el análisis falla (o el idioma no se admite), la consulta se borra:
    // no consume el límite ni aparece en el historial.
    await prisma.consulta.deleteMany({
      where: { id_consulta: consulta.id_consulta },
    });
    throw error;
  }

  if (contexto.sesionAnonimo) {
    await registrarConsultaAnonima(contexto.sesionAnonimo, contexto.ip);
  }

  return resultadoConsulta(consulta.id_consulta, completada);
}

export async function obtenerConsulta(
  idConsulta: number,
  solicitante: Solicitante,
) {
  // El administrador usa GET /admin/consultas/:id, que deja el acceso en la auditoría (HU-026)
  const consulta = await cargarConsultaCompleta(idConsulta);
  if (!puedeAcceder(consulta, solicitante)) throw notFound("Consulta");
  return conAtencionSugeridos(consulta); // Mejora 2: "Atiende ahora", "Hoy desde…"
}

export async function guardarRespuestas(
  idConsulta: number,
  idRonda: number,
  respuestas: RespuestaRonda[],
  solicitante: Solicitante,
) {
  const consulta = await cargarConsultaPropia(idConsulta, solicitante);
  if (consulta.estado !== "esperando_respuestas") {
    throw conflict("Esta consulta no está esperando respuestas");
  }

  const rondaActual = consulta.rondas[consulta.rondas.length - 1];
  if (!rondaActual || rondaActual.id_ronda !== idRonda) {
    throw conflict("Solo puedes responder la ronda de preguntas actual");
  }

  // Cada pregunta de la ronda debe responderse exactamente una vez
  const idsEsperados = new Set(rondaActual.preguntas.map((p) => p.id_pr));
  const idsRecibidos = new Set(respuestas.map((r) => r.id_pr));
  const coinciden =
    respuestas.length === idsRecibidos.size &&
    idsRecibidos.size === idsEsperados.size &&
    [...idsRecibidos].every((id) => idsEsperados.has(id));
  if (!coinciden) {
    throw badRequest(
      "Debes responder todas las preguntas de la ronda, una vez cada una",
    );
  }
  // Mejora 1: las preguntas cerradas solo aceptan sus opciones
  const preguntas = new Map(rondaActual.preguntas.map((p) => [p.id_pr, p]));
  for (const r of respuestas) {
    validarRespuestaSegunTipo(preguntas.get(r.id_pr)!, r.respuesta);
  }

  await bloquear(idConsulta, "esperando_respuestas");

  let completada: boolean;
  try {
    // Las respuestas se guardan antes de analizar: si la IA falla, el paciente puede reintentar
    await prisma.$transaction(
      respuestas.map((r) =>
        prisma.preguntaRespuesta.update({
          where: { id_pr: r.id_pr },
          data: { respuesta: r.respuesta },
        }),
      ),
    );
    const respondidas = new Map(respuestas.map((r) => [r.id_pr, r.respuesta]));
    const rondas = consulta.rondas.map((r) => ({
      ...r,
      preguntas: r.preguntas.map((p) => ({
        ...p,
        respuesta: respondidas.get(p.id_pr) ?? p.respuesta,
      })),
    }));
    const analisis = await analizarConversacion(
      consulta,
      conversacionDe(consulta.descripcion_sintomas, rondas),
    );
    completada = await aplicarAnalisis(idConsulta, rondas.length, analisis);
  } catch (error) {
    await desbloquear(idConsulta, "esperando_respuestas");
    throw error;
  }

  return resultadoConsulta(idConsulta, completada);
}

/**
 * HU-053: corregir una respuesta antes de confirmar. Se vuelve a analizar desde
 * esa ronda (las siguientes se descartan) sin gastar otra consulta.
 */
export async function corregirRespuesta(
  idConsulta: number,
  idPr: number,
  respuesta: string,
  solicitante: Solicitante,
) {
  const consulta = await cargarConsultaPropia(idConsulta, solicitante);
  if (consulta.estado !== "esperando_confirmacion") {
    throw conflict(
      "Solo puedes corregir respuestas antes de confirmar la consulta",
    );
  }

  const ronda = consulta.rondas.find((r) =>
    r.preguntas.some((p) => p.id_pr === idPr),
  );
  if (!ronda) throw notFound("Pregunta");
  validarRespuestaSegunTipo(
    ronda.preguntas.find((p) => p.id_pr === idPr)!,
    respuesta,
  );

  const rondas = consulta.rondas
    .filter((r) => r.numero_ronda <= ronda.numero_ronda)
    .map((r) => ({
      ...r,
      preguntas: r.preguntas.map((p) =>
        p.id_pr === idPr ? { ...p, respuesta } : p,
      ),
    }));

  await bloquear(idConsulta, "esperando_confirmacion");

  let completada: boolean;
  try {
    const analisis = await analizarConversacion(
      consulta,
      conversacionDe(consulta.descripcion_sintomas, rondas),
    );
    completada = await aplicarAnalisis(idConsulta, rondas.length, analisis, [
      prisma.preguntaRespuesta.update({
        where: { id_pr: idPr },
        data: { respuesta },
      }),
      ...borrarRondasDesde(idConsulta, ronda.numero_ronda + 1),
    ]);
  } catch (error) {
    // Nada se guardó todavía: la consulta vuelve a esperar la confirmación
    await desbloquear(idConsulta, "esperando_confirmacion");
    throw error;
  }

  return resultadoConsulta(idConsulta, completada);
}

/**
 * HU-052: empieza de nuevo con otra descripción sobre la MISMA consulta,
 * así no se descuenta otra del límite diario (CA-2).
 */
export async function reiniciarConsulta(
  idConsulta: number,
  descripcionSintomas: string,
  solicitante: Solicitante,
) {
  const consulta = await cargarConsultaPropia(idConsulta, solicitante);
  const estadoAnterior = consulta.estado;
  if (!ESTADOS_REINICIABLES.includes(estadoAnterior)) {
    throw conflict("Solo puedes reiniciar una consulta que todavía no terminó");
  }

  await bloquear(idConsulta, estadoAnterior);

  let completada: boolean;
  try {
    const analisis = await analizarConversacion(
      consulta,
      conversacionDe(descripcionSintomas, []),
    );
    completada = await aplicarAnalisis(idConsulta, 0, analisis, [
      prisma.consulta.update({
        where: { id_consulta: idConsulta },
        data: { descripcion_sintomas: descripcionSintomas },
      }),
      ...borrarRondasDesde(idConsulta, 1),
    ]);
  } catch (error) {
    await desbloquear(idConsulta, estadoAnterior);
    throw error;
  }

  return resultadoConsulta(idConsulta, completada);
}

/** HU-053: el paciente confirma el resumen y recién ahí ve el resultado */
export async function confirmarConsulta(
  idConsulta: number,
  solicitante: Solicitante,
) {
  await cargarConsultaPropia(idConsulta, solicitante);

  const { count } = await prisma.consulta.updateMany({
    where: { id_consulta: idConsulta, estado: "esperando_confirmacion" },
    data: { estado: "completada" },
  });
  if (count === 0)
    throw conflict("Esta consulta no está esperando confirmación");

  return resultadoConsulta(idConsulta, true);
}

export async function cancelarConsulta(
  idConsulta: number,
  solicitante: Solicitante,
) {
  const consulta = await prisma.consulta.findUnique({
    where: { id_consulta: idConsulta },
  });
  if (!consulta || !puedeAcceder(consulta, solicitante))
    throw notFound("Consulta");
  if (consulta.estado === "completada" || consulta.estado === "cancelada") {
    throw conflict("Esta consulta ya finalizó y no se puede cancelar");
  }

  return prisma.consulta.update({
    where: { id_consulta: idConsulta },
    data: { estado: "cancelada" },
  });
}

/**
 * HU-065: el paciente la quita de su historial. No se borra de verdad:
 * sigue contando para el límite diario (CA-2) y el administrador la conserva.
 */
export async function ocultarConsulta(idConsulta: number, idUsuario: number) {
  const idPaciente = await getIdPacientePorUsuario(idUsuario);
  const consulta = await prisma.consulta.findUnique({
    where: { id_consulta: idConsulta },
  });
  if (
    !consulta ||
    idPaciente === undefined ||
    consulta.id_paciente !== idPaciente ||
    consulta.oculta_paciente
  ) {
    throw notFound("Consulta");
  }

  await prisma.consulta.update({
    where: { id_consulta: idConsulta },
    data: { oculta_paciente: true },
  });
}

// Lo que muestra cada fila del historial. Los médicos van solo con el nombre:
// lo usa el PDF del historial (HU-064 CA-2)
const INCLUDE_HISTORIAL = {
  especialidad_sugerida: true,
  medicos_sugeridos: {
    orderBy: { orden_sugerencia: "asc" },
    select: { medico: { select: { usuario: { select: { nombre: true } } } } },
  },
} satisfies Prisma.ConsultaInclude;

/** "Sin terminar" agrupa las que esperan respuestas y las que quedaron en proceso */
function filtroEstado(estado?: EstadoConsulta): Prisma.ConsultaWhereInput {
  if (!estado) return {};
  if (estado === "esperando_respuestas") {
    return { estado: { in: ["esperando_respuestas", "en_proceso"] } };
  }
  return { estado };
}

function whereHistorial(
  idPaciente: number,
  filtros: FiltrosHistorial,
): Prisma.ConsultaWhereInput {
  return {
    id_paciente: idPaciente,
    oculta_paciente: false, // HU-065 CA-4
    fecha_consulta: filtros.fecha,
    id_especialidad_sugerida: filtros.idEspecialidad,
    nivel_urgencia: filtros.urgencia,
    ...filtroEstado(filtros.estado),
  };
}

/** Historial paginado y filtrado en el servidor (Mejora 3) */
export async function obtenerHistorialPaciente(
  idUsuario: number,
  filtros: FiltrosHistorial,
  pagina: number,
  porPagina: number,
) {
  const idPaciente = await getIdPacientePorUsuario(idUsuario);
  if (!idPaciente) {
    return { consultas: [], total: 0, pagina, porPagina, totalPaginas: 0 };
  }

  const where = whereHistorial(idPaciente, filtros);
  const [total, consultas] = await Promise.all([
    prisma.consulta.count({ where }),
    prisma.consulta.findMany({
      where,
      // id como desempate: dos consultas con la misma fecha no "saltan" de página
      orderBy: [{ fecha_consulta: "desc" }, { id_consulta: "desc" }],
      include: INCLUDE_HISTORIAL,
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    }),
  ]);

  return {
    consultas,
    total,
    pagina,
    porPagina,
    totalPaginas: Math.ceil(total / porPagina),
  };
}

/** Todas las consultas filtradas para el PDF de la lista, con un tope (Mejora 3) */
export async function exportarHistorialPaciente(
  idUsuario: number,
  filtros: FiltrosHistorial,
) {
  const idPaciente = await getIdPacientePorUsuario(idUsuario);
  if (!idPaciente) return { consultas: [], total: 0, truncado: false };

  const where = whereHistorial(idPaciente, filtros);
  const [total, consultas] = await Promise.all([
    prisma.consulta.count({ where }),
    prisma.consulta.findMany({
      where,
      orderBy: [{ fecha_consulta: "desc" }, { id_consulta: "desc" }],
      include: INCLUDE_HISTORIAL,
      take: MAX_CONSULTAS_HISTORIAL_EXPORTACION,
    }),
  ]);

  // truncado: hay más de las que entran en el PDF; el frontend lo avisa
  return { consultas, total, truncado: total > consultas.length };
}
// ─── Mi resumen (Mejora 3) ───────────────────────────────────────────────────

const NIVELES_URGENCIA = Object.values(NivelUrgencia);

/** 'AAAA-MM' en hora local, para agrupar por mes */
function claveMes(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`;
}

/** Los últimos N meses (contando el actual), cada uno con todas las urgencias en 0 */
function mesesVacios(cantidad: number) {
  const meses: { mes: string; urgencias: Record<NivelUrgencia, number> }[] = [];
  const cursor = new Date();
  cursor.setDate(1);
  cursor.setMonth(cursor.getMonth() - (cantidad - 1));
  for (let i = 0; i < cantidad; i++) {
    const urgencias = Object.fromEntries(
      NIVELES_URGENCIA.map((nivel) => [nivel, 0]),
    ) as Record<NivelUrgencia, number>;
    meses.push({ mes: claveMes(cursor), urgencias });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return meses;
}

/**
 * GET /consultas/historial/resumen: totales, especialidades, urgencias por mes,
 * última consulta y aviso de recurrencia. Las cifras salen de las consultas
 * completadas (las únicas con veredicto) que el paciente no ocultó.
 */
export async function obtenerResumenHistorial(idUsuario: number) {
  const urgenciasPorMes = mesesVacios(MESES_RESUMEN_URGENCIAS);
  const idPaciente = await getIdPacientePorUsuario(idUsuario);
  if (!idPaciente) {
    return {
      totalConsultas: 0,
      totalCompletadas: 0,
      porEspecialidad: [],
      urgenciasPorMes,
      ultimaConsulta: null,
      recurrencias: [],
    };
  }

  const visibles: Prisma.ConsultaWhereInput = {
    id_paciente: idPaciente,
    oculta_paciente: false, // HU-065 CA-4
  };
  const completadas: Prisma.ConsultaWhereInput = {
    ...visibles,
    estado: "completada",
  };

  const inicioMeses = new Date();
  inicioMeses.setHours(0, 0, 0, 0);
  inicioMeses.setDate(1);
  inicioMeses.setMonth(inicioMeses.getMonth() - (MESES_RESUMEN_URGENCIAS - 1));

  const inicioRecurrencia = getTodayRange().start;
  inicioRecurrencia.setDate(
    inicioRecurrencia.getDate() - (DIAS_VENTANA_RECURRENCIA - 1),
  );

  const [totalConsultas, totalCompletadas, conEspecialidad, recientes, ultima] =
    await Promise.all([
      prisma.consulta.count({ where: visibles }),
      prisma.consulta.count({ where: completadas }),
      prisma.consulta.findMany({
        where: { ...completadas, id_especialidad_sugerida: { not: null } },
        select: {
          fecha_consulta: true,
          especialidad_sugerida: {
            select: { id_especialidad: true, nombre: true },
          },
        },
      }),
      prisma.consulta.findMany({
        where: { ...completadas, fecha_consulta: { gte: inicioMeses } },
        select: { fecha_consulta: true, nivel_urgencia: true },
      }),
      prisma.consulta.findFirst({
        where: completadas,
        orderBy: [{ fecha_consulta: "desc" }, { id_consulta: "desc" }],
        select: {
          id_consulta: true,
          fecha_consulta: true,
          nivel_urgencia: true,
          especialidad_sugerida: {
            select: { id_especialidad: true, nombre: true },
          },
        },
      }),
    ]);

  // Por especialidad: total de siempre y cuántas cayeron en la ventana de recurrencia
  const especialidades = new Map<
    number,
    {
      idEspecialidad: number;
      nombre: string;
      cantidad: number;
      recientes: number;
    }
  >();
  for (const consulta of conEspecialidad) {
    const especialidad = consulta.especialidad_sugerida;
    if (!especialidad) continue;
    const fila = especialidades.get(especialidad.id_especialidad) ?? {
      idEspecialidad: especialidad.id_especialidad,
      nombre: especialidad.nombre,
      cantidad: 0,
      recientes: 0,
    };
    fila.cantidad++;
    if (consulta.fecha_consulta >= inicioRecurrencia) fila.recientes++;
    especialidades.set(especialidad.id_especialidad, fila);
  }
  const filas = [...especialidades.values()];

  const porEspecialidad = filas
    .map(({ idEspecialidad, nombre, cantidad }) => ({
      idEspecialidad,
      nombre,
      cantidad,
    }))
    .sort(
      (a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre),
    );

  // Aviso: la misma especialidad varias veces en poco tiempo
  const recurrencias = filas
    .filter((fila) => fila.recientes >= MIN_CONSULTAS_RECURRENCIA)
    .map(({ idEspecialidad, nombre, recientes }) => ({
      idEspecialidad,
      nombre,
      cantidad: recientes,
      dias: DIAS_VENTANA_RECURRENCIA,
    }))
    .sort((a, b) => b.cantidad - a.cantidad);

  for (const consulta of recientes) {
    if (!consulta.nivel_urgencia) continue;
    const mes = urgenciasPorMes.find(
      (m) => m.mes === claveMes(consulta.fecha_consulta),
    );
    if (mes) mes.urgencias[consulta.nivel_urgencia]++;
  }

  return {
    totalConsultas,
    totalCompletadas,
    porEspecialidad,
    urgenciasPorMes,
    ultimaConsulta: ultima
      ? {
          id_consulta: ultima.id_consulta,
          fecha_consulta: ultima.fecha_consulta,
          nivel_urgencia: ultima.nivel_urgencia,
          especialidad: ultima.especialidad_sugerida,
        }
      : null,
    recurrencias,
  };
}
// ─── Acceso ───────────────────────────────────────────────────────────────────

async function cargarConsultaCompleta(idConsulta: number) {
  const consulta = await prisma.consulta.findUnique({
    where: { id_consulta: idConsulta },
    include: INCLUDE_CONSULTA_COMPLETA,
  });
  if (!consulta) throw notFound("Consulta");

  // Si el paciente ocultó la consulta anterior, tampoco se muestra el vínculo (HU-065 CA-4)
  if (consulta.consulta_relacionada?.oculta_paciente) {
    return {
      ...consulta,
      consulta_relacionada: null,
      explicacion_relacion: null,
    };
  }
  return consulta;
}

/** La consulta con sus rondas, solo si pertenece a quien la pide */
async function cargarConsultaPropia(
  idConsulta: number,
  solicitante: Solicitante,
) {
  const consulta = await prisma.consulta.findUnique({
    where: { id_consulta: idConsulta },
    include: INCLUDE_RONDAS,
  });
  if (!consulta || !puedeAcceder(consulta, solicitante))
    throw notFound("Consulta");
  return consulta;
}

/**
 * Lo que responden los endpoints del triage. Si la consulta acaba de completarse,
 * se avisa por correo al paciente (HU-070) y se informa si se pudo enviar.
 */
async function resultadoConsulta(
  idConsulta: number,
  recienCompletada: boolean,
) {
  const correoEnviado = recienCompletada
    ? await notificarConsultaCompletada(idConsulta)
    : undefined;
  const consulta = conAtencionSugeridos(
    await cargarConsultaCompleta(idConsulta),
  ); // Mejora 2
  return { ...consulta, correoEnviado };
}

/** Solo el dueño de la consulta (paciente o misma sesión anónima) puede acceder a ella. */
function puedeAcceder(
  consulta: {
    id_paciente: number | null;
    sesion_anonimo: string | null;
    oculta_paciente: boolean;
  },
  solicitante: Solicitante,
): boolean {
  if (consulta.oculta_paciente) return false; // HU-065: para el paciente ya no existe
  if (consulta.id_paciente !== null)
    return consulta.id_paciente === solicitante.idPaciente;
  return consulta.sesion_anonimo === solicitante.sesionAnonimo;
}

/** Si llegan dos envíos a la vez, solo el primero cambia el estado */
async function bloquear(idConsulta: number, estadoEsperado: EstadoConsulta) {
  const { count } = await prisma.consulta.updateMany({
    where: { id_consulta: idConsulta, estado: estadoEsperado },
    data: { estado: "en_proceso" },
  });
  if (count === 0) throw conflict("Esta consulta ya se está procesando");
}

async function desbloquear(idConsulta: number, estado: EstadoConsulta) {
  await prisma.consulta.update({
    where: { id_consulta: idConsulta },
    data: { estado },
  });
}

/**
 * Mejora 1: el paciente registrado con fecha de nacimiento usa la de su perfil;
 * si no la tiene (o es visitante), la edad que indicó al iniciar, si la indicó.
 */
async function resolverEdad(
  contexto: ContextoConsulta,
): Promise<number | undefined> {
  if (contexto.idPaciente) {
    const paciente = await prisma.paciente.findUnique({
      where: { id_paciente: contexto.idPaciente },
      select: { fecha_nacimiento: true },
    });
    if (paciente?.fecha_nacimiento) {
      return calcularEdad(paciente.fecha_nacimiento);
    }
  }
  return contexto.edad;
}

async function registrarConsultaAnonima(
  sesionId: string,
  ip: string,
): Promise<void> {
  const { start } = getTodayRange();
  await prisma.limiteConsultaAnonimo.upsert({
    where: { sesion_id_fecha: { sesion_id: sesionId, fecha: start } },
    create: { sesion_id: sesionId, ip_address: ip, fecha: start, cantidad: 1 },
    update: { cantidad: { increment: 1 } },
  });
}
