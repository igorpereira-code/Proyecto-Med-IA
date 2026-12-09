import { badRequest } from "../errors/AppError";

// ─── Lectura de parámetros de la query (?pagina=2&urgencia=alto) ─────────────

/** Entero opcional de la query. Vacío → valor por defecto. Fuera de rango → 400. */
export function parsearEnteroQuery(
  valor: unknown,
  nombre: string,
  porDefecto: number,
  max: number,
): number {
  if (valor === undefined || valor === "") return porDefecto;
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1 || numero > max) {
    throw badRequest(`"${nombre}" debe ser un número entero entre 1 y ${max}`);
  }
  return numero;
}

/** ID opcional de la query (?especialidad=3). Vacío → undefined. */
export function parsearIdQuery(
  valor: unknown,
  nombre: string,
): number | undefined {
  if (valor === undefined || valor === "") return undefined;
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0)
    throw badRequest(`"${nombre}" inválido`);
  return id;
}

/** Valida que un filtro de la query sea uno de los valores permitidos (un enum) */
export function parsearOpcion<T extends string>(
  valor: unknown,
  opciones: readonly T[],
  nombre: string,
): T | undefined {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string" || !opciones.includes(valor as T)) {
    throw badRequest(`"${nombre}" debe ser uno de: ${opciones.join(", ")}`);
  }
  return valor as T;
}
