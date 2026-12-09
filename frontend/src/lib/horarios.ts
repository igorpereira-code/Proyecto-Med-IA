import { BloqueHorario } from "@/types";

// Mejora 2: utilidades del horario semanal del médico (mismas reglas que el backend)

export const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
/** El horario se muestra de lunes a domingo */
export const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0];
export const MAX_BLOQUES_POR_DIA = 4;
export const IDIOMAS_MEDICO = [
  "Español",
  "Inglés",
  "Quechua",
  "Aymara",
  "Guaraní",
  "Portugués",
];

/** "08:30" → 510 */
export function aMinutos(hora: string): number {
  const [horas, minutos] = hora.split(":").map(Number);
  return horas * 60 + minutos;
}

/** Día de la semana de hoy en Bolivia (0 = domingo), sin importar la zona del dispositivo */
export function diaDeHoyEnBolivia(): number {
  const dia = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/La_Paz",
    weekday: "short",
  }).format(new Date());
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(dia);
}

/** Bloques de un día, del más temprano al más tarde */
export function bloquesDelDia(
  horarios: BloqueHorario[],
  dia: number,
): BloqueHorario[] {
  return horarios
    .filter((b) => b.dia_semana === dia)
    .sort((a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio));
}

/** Mensaje de error de los bloques de un día, o null si están bien */
export function errorDelDia(bloques: BloqueHorario[]): string | null {
  if (bloques.length > MAX_BLOQUES_POR_DIA)
    return `Máximo ${MAX_BLOQUES_POR_DIA} bloques por día.`;
  const ordenados = [...bloques].sort(
    (a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio),
  );
  for (const [i, b] of ordenados.entries()) {
    if (!b.hora_inicio || !b.hora_fin) return "Completá las dos horas.";
    if (aMinutos(b.hora_inicio) >= aMinutos(b.hora_fin))
      return `${b.hora_inicio}–${b.hora_fin}: la hora de inicio debe ser anterior a la de fin.`;
    const anterior = ordenados[i - 1];
    if (anterior && aMinutos(b.hora_inicio) < aMinutos(anterior.hora_fin))
      return "Hay bloques que se cruzan.";
  }
  return null;
}
