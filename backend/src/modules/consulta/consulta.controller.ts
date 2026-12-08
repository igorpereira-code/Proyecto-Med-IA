import { Request, Response } from "express";
import { NivelUrgencia, EstadoConsulta } from "@prisma/client";
import {
  getIdPacientePorUsuario,
  crearConsulta,
  obtenerConsulta,
  guardarRespuestas,
  corregirRespuesta,
  reiniciarConsulta,
  confirmarConsulta,
  cancelarConsulta,
  ocultarConsulta,
  obtenerHistorialPaciente,
  Solicitante,
  RespuestaRonda,
  FiltrosHistorial,
  exportarHistorialPaciente,
  obtenerResumenHistorial,
} from "./consulta.service";
import { ok, AuthenticatedRequest } from "../../shared/types";
import { badRequest, forbidden } from "../../errors/AppError";
import { obtenerIdentificadorAnonimo } from "../../shared/sesion";
import { parsearRangoFechas } from "../../shared/fechas";
import {
  parsearEnteroQuery,
  parsearIdQuery,
  parsearOpcion,
} from "../../shared/query";
import {
  EDAD_MAXIMA_PACIENTE,
  MIN_LONGITUD_DESCRIPCION,
  MAX_LONGITUD_DESCRIPCION,
  MAX_LONGITUD_RESPUESTA,
  CONSULTAS_HISTORIAL_POR_PAGINA,
  MAX_CONSULTAS_HISTORIAL_POR_PAGINA,
} from "../../constants";
import { calcularUsoDiario } from "../../middleware/dailyLimit.middleware";

// ─── Validaciones de entrada ──────────────────────────────────────────────────

function validarDescripcion(valor: unknown): string {
  if (typeof valor !== "string" || !valor.trim()) {
    throw badRequest("Describe tus síntomas para iniciar la consulta");
  }
  const descripcion = valor.trim();
  if (descripcion.length < MIN_LONGITUD_DESCRIPCION) {
    throw badRequest(
      `Describe tus síntomas con más detalle (mínimo ${MIN_LONGITUD_DESCRIPCION} caracteres)`,
    );
  }
  if (descripcion.length > MAX_LONGITUD_DESCRIPCION) {
    throw badRequest(
      `La descripción no puede superar los ${MAX_LONGITUD_DESCRIPCION} caracteres`,
    );
  }
  return descripcion;
}

/** Mejora 1: edad opcional al iniciar (el registrado con fecha de nacimiento usa la de su perfil) */
function validarEdad(valor: unknown): number | undefined {
  if (valor === undefined || valor === null || valor === "") return undefined;
  const edad =
    typeof valor === "number" || typeof valor === "string"
      ? Number(valor)
      : NaN;
  if (!Number.isInteger(edad) || edad < 0 || edad > EDAD_MAXIMA_PACIENTE) {
    throw badRequest(
      `La edad debe ser un número entero entre 0 y ${EDAD_MAXIMA_PACIENTE}`,
    );
  }
  return edad;
}

function validarRespuesta(valor: unknown): string {
  const respuesta = typeof valor === "string" ? valor.trim() : "";
  if (!respuesta) throw badRequest("Debes responder todas las preguntas");
  if (respuesta.length > MAX_LONGITUD_RESPUESTA) {
    throw badRequest(
      `Cada respuesta puede tener como máximo ${MAX_LONGITUD_RESPUESTA} caracteres`,
    );
  }
  return respuesta;
}

function validarRespuestas(valor: unknown): RespuestaRonda[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw badRequest("Envía las respuestas de la ronda");
  }
  return valor.map((r) => {
    const id_pr = Number(r?.id_pr);
    if (!Number.isInteger(id_pr))
      throw badRequest("Cada respuesta debe indicar el id_pr de su pregunta");
    return { id_pr, respuesta: validarRespuesta(r?.respuesta) };
  });
}

/** ?desde&hasta&especialidad&urgencia&estado del historial (Mejora 3) */
function leerFiltrosHistorial(query: Request["query"]): FiltrosHistorial {
  return {
    fecha: parsearRangoFechas(query.desde, query.hasta),
    idEspecialidad: parsearIdQuery(query.especialidad, "especialidad"),
    urgencia: parsearOpcion(
      query.urgencia,
      Object.values(NivelUrgencia),
      "urgencia",
    ),
    estado: parsearOpcion(
      query.estado,
      Object.values(EstadoConsulta),
      "estado",
    ),
  };
}
function parsearId(valor: string, nombre: string): number {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`${nombre} inválido`);
  return id;
}

/** Quién hace la petición: paciente registrado o sesión anónima. */
async function obtenerSolicitante(req: Request): Promise<Solicitante> {
  const usuario = (req as AuthenticatedRequest).usuario;
  return {
    idPaciente: usuario
      ? await getIdPacientePorUsuario(usuario.id_usuario)
      : undefined,
    sesionAnonimo: obtenerIdentificadorAnonimo(req),
  };
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function iniciar(req: Request, res: Response) {
  const descripcion = validarDescripcion(req.body?.descripcion_sintomas);
  const edad = validarEdad(req.body?.edad);
  const usuario = (req as AuthenticatedRequest).usuario;

  let idPaciente: number | undefined;
  if (usuario) {
    idPaciente = await getIdPacientePorUsuario(usuario.id_usuario);
    if (!idPaciente)
      throw forbidden("Solo los pacientes pueden realizar consultas de triage");
  }

  const consulta = await crearConsulta(descripcion, {
    idPaciente,
    sesionAnonimo: idPaciente ? undefined : obtenerIdentificadorAnonimo(req),
    ip: req.ip ?? "desconocida",
    edad,
  });
  res.status(201).json(ok(consulta));
}

export async function obtener(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const consulta = await obtenerConsulta(
    idConsulta,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

export async function responderRonda(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const idRonda = parsearId(req.params.idRonda, "ID de ronda");
  const respuestas = validarRespuestas(req.body?.respuestas);

  const consulta = await guardarRespuestas(
    idConsulta,
    idRonda,
    respuestas,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

/** PATCH /consultas/:id/respuestas/:idPr — corrige una respuesta antes de confirmar (HU-053) */
export async function editarRespuesta(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const idPr = parsearId(req.params.idPr, "ID de pregunta");
  const respuesta = validarRespuesta(req.body?.respuesta);

  const consulta = await corregirRespuesta(
    idConsulta,
    idPr,
    respuesta,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

/** POST /consultas/:id/reiniciar — vuelve a empezar con otra descripción (HU-052) */
export async function reiniciar(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const descripcion = validarDescripcion(req.body?.descripcion_sintomas);

  const consulta = await reiniciarConsulta(
    idConsulta,
    descripcion,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

/** POST /consultas/:id/confirmar — el paciente confirma el resumen (HU-053) */
export async function confirmar(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const consulta = await confirmarConsulta(
    idConsulta,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

export async function cancelar(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const consulta = await cancelarConsulta(
    idConsulta,
    await obtenerSolicitante(req),
  );
  res.json(ok(consulta));
}

/** DELETE /consultas/:id — la quita del historial del paciente (HU-065) */
export async function eliminar(req: Request, res: Response) {
  const idConsulta = parsearId(req.params.id, "ID de consulta");
  const { id_usuario } = (req as AuthenticatedRequest).usuario;
  await ocultarConsulta(idConsulta, id_usuario);
  res.json(ok({ message: "Consulta eliminada de tu historial" }));
}

/** GET /consultas/historial/exportar?desde&hasta&especialidad&urgencia&estado (Mejora 3) */
export async function exportarHistorial(req: Request, res: Response) {
  const usuario = (req as AuthenticatedRequest).usuario;
  const filtros = leerFiltrosHistorial(req.query);
  res.json(ok(await exportarHistorialPaciente(usuario.id_usuario, filtros)));
}
/** GET /consultas/historial/resumen — "Mi resumen" del paciente (Mejora 3) */
export async function resumenHistorial(req: Request, res: Response) {
  const usuario = (req as AuthenticatedRequest).usuario;
  res.json(ok(await obtenerResumenHistorial(usuario.id_usuario)));
}
/** GET /consultas/historial?pagina&porPagina&desde&hasta&especialidad&urgencia&estado (Mejora 3) */
export async function historial(req: Request, res: Response) {
  const usuario = (req as AuthenticatedRequest).usuario;
  const filtros = leerFiltrosHistorial(req.query);
  const pagina = parsearEnteroQuery(
    req.query.pagina,
    "pagina",
    1,
    Number.MAX_SAFE_INTEGER,
  );
  const porPagina = parsearEnteroQuery(
    req.query.porPagina,
    "porPagina",
    CONSULTAS_HISTORIAL_POR_PAGINA,
    MAX_CONSULTAS_HISTORIAL_POR_PAGINA,
  );
  res.json(
    ok(
      await obtenerHistorialPaciente(
        usuario.id_usuario,
        filtros,
        pagina,
        porPagina,
      ),
    ),
  );
}

export async function restantes(req: Request, res: Response) {
  res.json(ok(await calcularUsoDiario(req)));
}
