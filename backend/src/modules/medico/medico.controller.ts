import { Request, Response } from 'express'
import {
  getMedicosPorEspecialidad,
  getDetalleMedico,
  getPerfilMedico,
  actualizarPerfilMedico,
  cambiarDisponibilidad,
  listarMedicos,
  listarCentrosSalud,
  crearMedico,
  actualizarMedico,
  cambiarEstadoMedico,
  actualizarFotoMedico,
  getEstadisticasMedico,
  getHorariosMedico,
  reemplazarHorariosMedico,
  DatosNuevoMedico,
  CambiosMedico,
  CambiosPerfilMedico,
} from './medico.service'
import { ok, AuthenticatedRequest } from '../../shared/types'
import { badRequest } from '../../errors/AppError'
import { parsearRangoFechas, formatearFechaLocal } from '../../shared/fechas'
import { aMinutos, BloqueHorario } from '../../shared/horarios'
import {
  MIN_LONGITUD_NOMBRE,
  MAX_LONGITUD_NOMBRE,
  MIN_LONGITUD_DESCRIPCION_MEDICO,
  MAX_LONGITUD_DESCRIPCION_MEDICO,
  MIN_LONGITUD_TELEFONO,
  MAX_LONGITUD_TELEFONO,
  MAX_BYTES_FOTO_MEDICO,
  DIAS_PERIODO_POR_DEFECTO,
  IDIOMAS_MEDICO,
  MAX_LONGITUD_FORMACION,
  MAX_ANIOS_EXPERIENCIA,
  MAX_AREAS_ATENCION,
  MIN_LONGITUD_AREA_ATENCION,
  MAX_LONGITUD_AREA_ATENCION,
  MAX_BLOQUES_HORARIO_POR_DIA,
} from '../../constants'

// ─── Validaciones de entrada ──────────────────────────────────────────────────

const REGEX_CORREO   = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const REGEX_TELEFONO = /^\+?[0-9\s-]+$/

function parsearId(valor: unknown, nombre: string): number {
  const id = Number(valor)
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`${nombre} inválido`)
  return id
}

function validarTexto(valor: unknown, campo: string, min: number, max: number): string {
  if (typeof valor !== 'string' || !valor.trim()) throw badRequest(`El campo "${campo}" es obligatorio`)
  const limpio = valor.trim()
  if (limpio.length < min || limpio.length > max) {
    throw badRequest(`El campo "${campo}" debe tener entre ${min} y ${max} caracteres`)
  }
  return limpio
}

function validarCorreo(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) throw badRequest('El campo "correo" es obligatorio')
  const correo = valor.trim()
  if (!REGEX_CORREO.test(correo)) throw badRequest('El correo electrónico no es válido')
  return correo
}

function validarTelefono(valor: unknown): string {
  const telefono = validarTexto(valor, 'teléfono', MIN_LONGITUD_TELEFONO, MAX_LONGITUD_TELEFONO)
  if (!REGEX_TELEFONO.test(telefono)) throw badRequest('El teléfono solo puede contener números, espacios, guiones y "+"')
  return telefono
}

/** Valida un campo solo si viene en el body (para ediciones parciales). */
function siViene<T>(body: Record<string, unknown>, clave: string, validar: (v: unknown) => T): T | undefined {
  return body[clave] === undefined ? undefined : validar(body[clave])
}

function validarNuevoMedico(body: unknown): DatosNuevoMedico {
  const datos = (body ?? {}) as Record<string, unknown>
  if (datos.id_especialidad === undefined || datos.id_especialidad === null || datos.id_especialidad === '') {
    throw badRequest('Selecciona la especialidad del médico') // HU-018 CA-2
  }
  if (datos.id_centro_salud === undefined || datos.id_centro_salud === null || datos.id_centro_salud === '') {
    throw badRequest('Selecciona el centro de salud del médico')
  }
  return {
    nombre:                  validarTexto(datos.nombre, 'nombre', MIN_LONGITUD_NOMBRE, MAX_LONGITUD_NOMBRE),
    correo:                  validarCorreo(datos.correo),
    id_especialidad:         parsearId(datos.id_especialidad, 'ID de especialidad'),
    id_centro_salud:         parsearId(datos.id_centro_salud, 'ID de centro de salud'),
    descripcion_profesional: validarTexto(datos.descripcion_profesional, 'descripción profesional', MIN_LONGITUD_DESCRIPCION_MEDICO, MAX_LONGITUD_DESCRIPCION_MEDICO),
    telefono_contacto:       validarTelefono(datos.telefono_contacto),
  }
}

function validarCambiosMedico(body: unknown): CambiosMedico {
  const datos = (body ?? {}) as Record<string, unknown>
  const cambios: CambiosMedico = {
    nombre:                  siViene(datos, 'nombre', (v) => validarTexto(v, 'nombre', MIN_LONGITUD_NOMBRE, MAX_LONGITUD_NOMBRE)),
    correo:                  siViene(datos, 'correo', validarCorreo),
    id_especialidad:         siViene(datos, 'id_especialidad', (v) => parsearId(v, 'ID de especialidad')),
    id_centro_salud:         siViene(datos, 'id_centro_salud', (v) => parsearId(v, 'ID de centro de salud')),
    descripcion_profesional: siViene(datos, 'descripcion_profesional', (v) => validarTexto(v, 'descripción profesional', MIN_LONGITUD_DESCRIPCION_MEDICO, MAX_LONGITUD_DESCRIPCION_MEDICO)),
    telefono_contacto:       siViene(datos, 'telefono_contacto', validarTelefono),
  }
  if (Object.values(cambios).every((v) => v === undefined)) {
    throw badRequest('Envía al menos un campo para actualizar')
  }
  return cambios
}

// ─── Perfil profesional y horario (Mejora 2) ──────────────────────────────────

/** Texto opcional: vacío o null lo quita */
function validarFormacion(valor: unknown): string | null {
  if (valor === null || (typeof valor === 'string' && !valor.trim())) return null
  if (typeof valor !== 'string') throw badRequest('La formación no es válida')
  const formacion = valor.trim()
  if (formacion.length > MAX_LONGITUD_FORMACION) {
    throw badRequest(`La formación puede tener como máximo ${MAX_LONGITUD_FORMACION} caracteres`)
  }
  return formacion
}

function validarExperiencia(valor: unknown): number | null {
  if (valor === null || valor === '') return null
  const anios = typeof valor === 'number' || typeof valor === 'string' ? Number(valor) : NaN
  if (!Number.isInteger(anios) || anios < 0 || anios > MAX_ANIOS_EXPERIENCIA) {
    throw badRequest(`Los años de experiencia deben ser un número entero entre 0 y ${MAX_ANIOS_EXPERIENCIA}`)
  }
  return anios
}

function validarIdiomas(valor: unknown): string[] {
  if (!Array.isArray(valor)) throw badRequest('Los idiomas deben enviarse como una lista')
  const permitidos: readonly string[] = IDIOMAS_MEDICO
  if (!valor.every((idioma) => typeof idioma === 'string' && permitidos.includes(idioma))) {
    throw badRequest(`Los idiomas deben ser de esta lista: ${IDIOMAS_MEDICO.join(', ')}`)
  }
  return [...new Set(valor as string[])]
}

function validarAreas(valor: unknown): string[] {
  if (!Array.isArray(valor)) throw badRequest('Las áreas de atención deben enviarse como una lista')
  if (valor.length > MAX_AREAS_ATENCION) {
    throw badRequest(`Puedes indicar como máximo ${MAX_AREAS_ATENCION} áreas de atención`)
  }
  const areas = valor.map((area) => {
    if (typeof area !== 'string') throw badRequest('Cada área de atención debe ser un texto')
    const limpia = area.trim().replace(/\s+/g, ' ')
    if (limpia.length < MIN_LONGITUD_AREA_ATENCION || limpia.length > MAX_LONGITUD_AREA_ATENCION) {
      throw badRequest(`Cada área de atención debe tener entre ${MIN_LONGITUD_AREA_ATENCION} y ${MAX_LONGITUD_AREA_ATENCION} caracteres`)
    }
    return limpia
  })
  const sinRepetir = new Set(areas.map((a) => a.toLowerCase()))
  if (sinRepetir.size !== areas.length) throw badRequest('Hay áreas de atención repetidas')
  return areas
}

const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

/** Bloques del horario semanal: día 0 a 6, "HH:MM", inicio antes que fin, sin cruces y hasta 4 por día */
function validarHorarios(valor: unknown): BloqueHorario[] {
  if (!Array.isArray(valor)) throw badRequest('El horario debe enviarse como una lista de bloques')

  const bloques = valor.map((b) => {
    const { dia_semana, hora_inicio, hora_fin } = (b ?? {}) as Record<string, unknown>
    if (!Number.isInteger(dia_semana) || (dia_semana as number) < 0 || (dia_semana as number) > 6) {
      throw badRequest('El día de cada bloque debe ser un número de 0 (domingo) a 6 (sábado)')
    }
    if (typeof hora_inicio !== 'string' || typeof hora_fin !== 'string' || !REGEX_HORA.test(hora_inicio) || !REGEX_HORA.test(hora_fin)) {
      throw badRequest('Las horas deben tener el formato HH:MM, por ejemplo 08:00')
    }
    if (aMinutos(hora_inicio) >= aMinutos(hora_fin)) {
      throw badRequest(`El bloque ${hora_inicio}–${hora_fin} debe empezar antes de terminar`)
    }
    return { dia_semana: dia_semana as number, hora_inicio, hora_fin }
  })

  for (let dia = 0; dia <= 6; dia++) {
    const delDia = bloques
      .filter((b) => b.dia_semana === dia)
      .sort((a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio))
    if (delDia.length > MAX_BLOQUES_HORARIO_POR_DIA) {
      throw badRequest(`Cada día puede tener como máximo ${MAX_BLOQUES_HORARIO_POR_DIA} bloques`)
    }
    const cruce = delDia.find((b, i) => i > 0 && aMinutos(b.hora_inicio) < aMinutos(delDia[i - 1].hora_fin))
    if (cruce) throw badRequest(`Hay bloques que se cruzan en el mismo día (${cruce.hora_inicio})`)
  }
  return bloques
}

/** HU-041: el médico no puede cambiar su especialidad. Mejora 2: suma formación, experiencia, idiomas y áreas */
function validarCambiosPerfil(body: unknown): CambiosPerfilMedico {
  const datos = (body ?? {}) as Record<string, unknown>
  const cambios: CambiosPerfilMedico = {
    descripcion_profesional: siViene(datos, 'descripcion_profesional', (v) => validarTexto(v, 'descripción profesional', MIN_LONGITUD_DESCRIPCION_MEDICO, MAX_LONGITUD_DESCRIPCION_MEDICO)),
    telefono_contacto:       siViene(datos, 'telefono_contacto', validarTelefono),
    formacion:               siViene(datos, 'formacion', validarFormacion),
    anios_experiencia:       siViene(datos, 'anios_experiencia', validarExperiencia),
    idiomas:                 siViene(datos, 'idiomas', validarIdiomas),
    areas_atencion:          siViene(datos, 'areas_atencion', validarAreas),
  }
  if (Object.values(cambios).every((v) => v === undefined)) {
    throw badRequest('Envía al menos un dato de tu perfil para actualizar')
  }
  return cambios
}

// Data URL de una imagen JPG o PNG en base64 (el navegador ya la recortó a 256×256)
const REGEX_FOTO = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/

// Primeros bytes reales de cada formato: evita que se guarde otra cosa con el tipo cambiado
const FIRMAS_IMAGEN: Record<string, number[]> = {
  jpeg: [0xff, 0xd8, 0xff],
  png:  [0x89, 0x50, 0x4e, 0x47],
}

/** HU-060 CA-1/CA-2: solo JPG o PNG reales y dentro del tamaño permitido */
function validarFoto(valor: unknown): string {
  const coincidencia = typeof valor === 'string' ? REGEX_FOTO.exec(valor) : null
  if (!coincidencia) throw badRequest('La foto debe ser una imagen JPG o PNG')

  const [, formato, base64] = coincidencia
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length > MAX_BYTES_FOTO_MEDICO) {
    throw badRequest(`La foto procesada no puede superar ${MAX_BYTES_FOTO_MEDICO / 1024} KB`)
  }
  if (!FIRMAS_IMAGEN[formato].every((byte, i) => bytes[i] === byte)) {
    throw badRequest('El archivo no es una imagen JPG o PNG válida')
  }
  return valor as string
}

// ─── Handlers públicos y del propio médico ────────────────────────────────────

export async function porEspecialidad(req: Request, res: Response) {
  const medicos = await getMedicosPorEspecialidad(parsearId(req.params.idEspecialidad, 'ID de especialidad'))
  res.json(ok(medicos))
}

export async function detalle(req: Request, res: Response) {
  const medico = await getDetalleMedico(parsearId(req.params.id, 'ID de médico'))
  res.json(ok(medico))
}

export async function miPerfil(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const perfil         = await getPerfilMedico(id_usuario)
  res.json(ok(perfil))
}

export async function actualizarPerfil(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const medico         = await actualizarPerfilMedico(id_usuario, validarCambiosPerfil(req.body))
  res.json(ok(medico))
}

export async function toggleDisponibilidad(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const disponible     = req.body?.disponible
  if (typeof disponible !== 'boolean') throw badRequest('El campo "disponible" debe ser true o false')

  const medico = await cambiarDisponibilidad(id_usuario, disponible)
  res.json(ok(medico))
}

/** GET /medicos/estadisticas?desde&hasta — por defecto, el último mes (HU-061) */
export async function estadisticas(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const periodo        = parsearRangoFechas(req.query.desde, req.query.hasta, DIAS_PERIODO_POR_DEFECTO)
  const datos          = await getEstadisticasMedico(id_usuario, periodo)
  res.json(ok({
    ...datos,
    desde: periodo.gte ? formatearFechaLocal(periodo.gte) : null,
    hasta: periodo.lt ? formatearFechaLocal(new Date(periodo.lt.getTime() - 1)) : null,
  }))
}

/** Mejora 2: GET /medicos/perfil/horarios */
export async function misHorarios(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  res.json(ok(await getHorariosMedico(id_usuario)))
}

/** Mejora 2: PUT /medicos/perfil/horarios con { bloques } — reemplaza el horario y devuelve el perfil */
export async function guardarHorarios(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const perfil         = await reemplazarHorariosMedico(id_usuario, validarHorarios(req.body?.bloques))
  res.json(ok(perfil))
}

export async function actualizarFoto(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const medico         = await actualizarFotoMedico(id_usuario, validarFoto(req.body?.imagen))
  res.json(ok(medico))
}

export async function eliminarFoto(req: Request, res: Response) {
  const { id_usuario } = (req as AuthenticatedRequest).usuario
  const medico         = await actualizarFotoMedico(id_usuario, null)
  res.json(ok(medico))
}

// ─── Handlers del administrador ───────────────────────────────────────────────

export async function listar(_req: Request, res: Response) {
  const medicos = await listarMedicos()
  res.json(ok(medicos))
}

export async function centros(_req: Request, res: Response) {
  const centrosSalud = await listarCentrosSalud()
  res.json(ok(centrosSalud))
}

export async function crear(req: Request, res: Response) {
  const resultado = await crearMedico(validarNuevoMedico(req.body))
  res.status(201).json(ok(resultado))
}

export async function actualizar(req: Request, res: Response) {
  const idMedico = parsearId(req.params.id, 'ID de médico')
  const medico   = await actualizarMedico(idMedico, validarCambiosMedico(req.body))
  res.json(ok(medico))
}

export async function cambiarEstado(req: Request, res: Response) {
  const idMedico = parsearId(req.params.id, 'ID de médico')
  const activo   = req.body?.activo
  if (typeof activo !== 'boolean') throw badRequest('El campo "activo" debe ser true o false')

  const medico = await cambiarEstadoMedico(idMedico, activo)
  res.json(ok(medico))
}
