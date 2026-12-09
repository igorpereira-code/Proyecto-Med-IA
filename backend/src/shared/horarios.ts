import { ZONA_HORARIA_BOLIVIA } from "../constants";

// ─── Horario de atención de los médicos (Mejora 2) ───────────────────────────
// Funciones puras: no usan la base de datos. Las horas son "HH:MM" en hora de Bolivia.

export interface BloqueHorario {
  dia_semana: number; // 0 = domingo ... 6 = sábado
  hora_inicio: string;
  hora_fin: string;
}

/** Día de la semana y minutos desde la medianoche */
export interface Momento {
  dia: number;
  minutos: number;
}

export type EstadoAtencion =
  | "atiende_ahora"
  | "atiende_hoy"
  | "proxima"
  | "en_pausa"
  | "sin_horario";

export interface Atencion {
  estado: EstadoAtencion;
  texto: string;
  minutosHasta: number | null; // 0 si atiende ahora; null si no hay próxima atención
}

const MINUTOS_POR_DIA = 24 * 60;
const DIAS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0]; // el resumen empieza el lunes
const DIA_INGLES: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const FORMATO_BOLIVIA = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_HORARIA_BOLIVIA,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "08:30" → 510 */
export function aMinutos(hora: string): number {
  const [horas, minutos] = hora.split(":").map(Number);
  return horas * 60 + minutos;
}

/** El día y la hora actuales en Bolivia, sin importar la zona horaria del servidor */
export function ahoraEnBolivia(fecha: Date = new Date()): Momento {
  const partes = Object.fromEntries(
    FORMATO_BOLIVIA.formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  return {
    dia: DIA_INGLES[partes.weekday],
    minutos: Number(partes.hour) * 60 + Number(partes.minute),
  };
}

function ordenarBloques<T extends BloqueHorario>(bloques: T[]): T[] {
  return [...bloques].sort(
    (a, b) =>
      a.dia_semana - b.dia_semana ||
      aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio),
  );
}

/**
 * Si el médico atiende ahora o cuándo es su próxima atención (HU-058).
 * "En pausa" (disponible = false) y "sin horario" quedan siempre al final de las sugerencias.
 */
export function estadoAtencion(
  horarios: BloqueHorario[],
  disponible: boolean,
  ahora: Momento,
): Atencion {
  if (!disponible) {
    return { estado: "en_pausa", texto: "En pausa", minutosHasta: null };
  }
  if (horarios.length === 0) {
    return {
      estado: "sin_horario",
      texto: "Sin horario cargado",
      minutosHasta: null,
    };
  }

  const bloques = ordenarBloques(horarios);
  const actual = bloques.find(
    (b) =>
      b.dia_semana === ahora.dia &&
      aMinutos(b.hora_inicio) <= ahora.minutos &&
      ahora.minutos < aMinutos(b.hora_fin),
  );
  if (actual) {
    return {
      estado: "atiende_ahora",
      texto: `Atiende ahora, hasta las ${actual.hora_fin}`,
      minutosHasta: 0,
    };
  }

  // El próximo inicio, de hoy a la misma fecha de la semana que viene
  for (let desplazamiento = 0; desplazamiento <= 7; desplazamiento++) {
    const dia = (ahora.dia + desplazamiento) % 7;
    const siguiente = bloques.find(
      (b) =>
        b.dia_semana === dia &&
        (desplazamiento > 0 || aMinutos(b.hora_inicio) > ahora.minutos),
    );
    if (!siguiente) continue;

    const minutosHasta =
      desplazamiento * MINUTOS_POR_DIA +
      aMinutos(siguiente.hora_inicio) -
      ahora.minutos;
    if (desplazamiento === 0) {
      return {
        estado: "atiende_hoy",
        texto: `Hoy desde las ${siguiente.hora_inicio}`,
        minutosHasta,
      };
    }
    const cuando = desplazamiento === 1 ? "mañana" : DIAS[dia];
    return {
      estado: "proxima",
      texto: `Próxima atención: ${cuando} ${siguiente.hora_inicio}`,
      minutosHasta,
    };
  }
  // No se llega aquí: con al menos un bloque siempre hay un próximo inicio
  return {
    estado: "sin_horario",
    texto: "Sin horario cargado",
    minutosHasta: null,
  };
}

/** "Lun a Vie 08:00–12:00 y 15:00–19:00 · Sáb 09:00–12:00" */
export function resumirHorario(horarios: BloqueHorario[]): string {
  if (horarios.length === 0) return "Sin horario cargado";

  const bloques = ordenarBloques(horarios);
  const textoDelDia = (dia: number) =>
    bloques
      .filter((b) => b.dia_semana === dia)
      .map((b) => `${b.hora_inicio}–${b.hora_fin}`)
      .join(" y ");

  // Días seguidos con el mismo horario se agrupan: "Lun a Vie", "Sáb y Dom"
  const grupos: { dias: number[]; texto: string }[] = [];
  for (const dia of ORDEN_SEMANA) {
    const texto = textoDelDia(dia);
    const ultimo = grupos[grupos.length - 1];
    const seguido =
      ultimo &&
      ORDEN_SEMANA.indexOf(ultimo.dias[ultimo.dias.length - 1]) ===
        ORDEN_SEMANA.indexOf(dia) - 1;
    if (texto && ultimo?.texto === texto && seguido) ultimo.dias.push(dia);
    else if (texto) grupos.push({ dias: [dia], texto });
  }

  return grupos
    .map(({ dias, texto }) => {
      const primero = DIAS_CORTOS[dias[0]];
      const ultimo = DIAS_CORTOS[dias[dias.length - 1]];
      const nombre =
        dias.length === 1
          ? primero
          : `${primero} ${dias.length === 2 ? "y" : "a"} ${ultimo}`;
      return `${nombre} ${texto}`;
    })
    .join(" · ");
}
