import type { EntradaAnalisis, PreguntaIA } from "./ia.service";
import { ESPECIALIDAD_POR_DEFECTO } from "../../constants";

// Palabras clave para probar los distintos caminos del flujo sin gastar crédito:
//   [complejo]    → caso complejo (RN-002)
//   [sin_fin]     → siempre pide preguntas (para probar el límite de rondas)
//   [otro_idioma] → idioma no soportado (HU-054)
//   [sin_relacion] → no relaciona con consultas anteriores (Mejora 3)
const MARCA_COMPLEJO = "[complejo]";
const MARCA_SIN_RELACION = "[sin_relacion]";
const MARCA_SIN_FIN = "[sin_fin]";
const MARCA_OTRO_IDIOMA = "[otro_idioma]";

const EDAD_PEDIATRIA_SIMULADO = 14; // la misma regla que el prompt real

const PALABRAS_ALARMA = [
  "pecho",
  "respirar",
  "desmay",
  "convuls",
  "sangrado",
  "chest",
  "breath",
];

// HU-013 CA-1: sin "desde cuándo" la descripción se considera ambigua
const PATRON_DURACION =
  /\b(hace|desde|ayer|hoy|d[ií]as?|semanas?|meses|horas?|since|ago|days?|weeks?|yesterday|today)\b/;
const PATRON_INGLES =
  /\b(i|my|have|has|pain|since|feel|hurts?|the|and|days?)\b/g;

const MAPA_ESPECIALIDADES: { palabras: string[]; especialidad: string }[] = [
  {
    palabras: ["cabeza", "mareo", "head", "dizzy"],
    especialidad: "Neurología",
  },
  {
    palabras: ["pecho", "corazón", "palpita", "chest", "heart"],
    especialidad: "Cardiología",
  },
  {
    palabras: ["estómago", "barriga", "diarrea", "stomach"],
    especialidad: "Gastroenterología",
  },
  {
    palabras: ["rodilla", "hueso", "espalda", "knee", "back"],
    especialidad: "Traumatología",
  },
  {
    palabras: ["piel", "granos", "mancha", "skin", "rash"],
    especialidad: "Dermatología",
  },
  {
    palabras: ["ojo", "vista", "borroso", "eye", "blurry"],
    especialidad: "Oftalmología",
  },
  {
    palabras: ["oído", "garganta", "nariz", "ear", "throat"],
    especialidad: "Otorrinolaringología",
  },
];

// Mejora 1: una pregunta de cada tipo, para probar todos los controles de respuesta
const PREGUNTAS_EJEMPLO: Record<"es" | "en", PreguntaIA[]> = {
  es: [
    {
      texto: "¿Hace cuánto tiempo empezaron las molestias?",
      tipo: "opcion_unica",
      opciones: ["Hoy", "Desde ayer", "Hace unos días", "Hace más de una semana"],
    },
    {
      texto: "¿En qué parte del cuerpo sientes la molestia?",
      tipo: "texto",
      opciones: [],
    },
    {
      texto: "¿Tienes algún otro síntoma?",
      tipo: "opcion_multiple",
      opciones: ["Fiebre", "Náuseas", "Mareos", "Ninguno de estos"],
    },
    {
      texto: "Del 1 al 10, ¿qué tan fuerte es la molestia?",
      tipo: "escala",
      opciones: [],
    },
    { texto: "¿Te pasó algo parecido antes?", tipo: "si_no", opciones: [] },
  ],
  en: [
    {
      texto: "How long have you had these symptoms?",
      tipo: "opcion_unica",
      opciones: ["Today", "Since yesterday", "A few days", "More than a week"],
    },
    { texto: "Where in your body do you feel it?", tipo: "texto", opciones: [] },
    {
      texto: "Do you have any other symptoms?",
      tipo: "opcion_multiple",
      opciones: ["Fever", "Nausea", "Dizziness", "None of these"],
    },
    {
      texto: "From 1 to 10, how strong is it?",
      tipo: "escala",
      opciones: [],
    },
    { texto: "Has this happened before?", tipo: "si_no", opciones: [] },
  ],
};

function textoCompleto(entrada: EntradaAnalisis): string {
  const respuestas = entrada.rondas.flatMap((r) =>
    r.preguntas.map((p) => p.respuesta),
  );
  return [entrada.descripcion, ...respuestas].join(" ").toLowerCase();
}

function detectarIdioma(texto: string): "es" | "en" | "otro" {
  if (texto.includes(MARCA_OTRO_IDIOMA)) return "otro";
  const palabrasIngles = texto.match(PATRON_INGLES)?.length ?? 0;
  return palabrasIngles >= 3 ? "en" : "es";
}

/** Especialidades del catálogo que coinciden con el texto, en el orden del mapa */
function especialidadesMencionadas(
  texto: string,
  catalogo: string[],
): string[] {
  return MAPA_ESPECIALIDADES.filter(
    (m) =>
      catalogo.includes(m.especialidad) &&
      m.palabras.some((p) => texto.includes(p)),
  ).map((m) => m.especialidad);
}

/**
 * Mejora 3: imita a la IA relacionando la consulta con la anterior más reciente
 * de la misma especialidad (si hay historial y no se pidió [sin_relacion]).
 */
function relacionSimulada(
  entrada: EntradaAnalisis,
  especialidad: string,
  texto: string,
  idioma: "es" | "en" | "otro",
) {
  if (texto.includes(MARCA_SIN_RELACION)) return null;
  const anterior = entrada.historial?.find(
    (c) => c.especialidad === especialidad,
  );
  if (!anterior) return null;
  return {
    codigo: anterior.codigo,
    explicacion:
      idioma === "en"
        ? `(Simulated) You already consulted for something similar on ${anterior.fecha} (${anterior.especialidad}).`
        : `(Simulado) Ya consultaste por algo parecido el ${anterior.fecha} (${anterior.especialidad}).`,
  };
}

export function generarRespuestaSimulada(entrada: EntradaAnalisis): unknown {
  const texto = textoCompleto(entrada);
  const idioma = detectarIdioma(texto);

  if (texto.includes(MARCA_COMPLEJO)) {
    return {
      suficienteInformacion: false,
      casoComplejo: true,
      idioma,
      resumenSintomas: [],
      preguntasSeguimiento: [],
      sintomas: [],
    };
  }

  const sintomas = [
    {
      descripcion: entrada.descripcion.slice(0, 200),
      zona_cuerpo: "no especificada",
      duracion_estimada: "no especificada",
      relevancia: 4,
    },
  ];
  const resumenSintomas = [entrada.descripcion.slice(0, 80)];

  const hayAlarma = PALABRAS_ALARMA.some((p) => texto.includes(p));
  const mencionadas = especialidadesMencionadas(texto, entrada.especialidades);
  const esAmbigua = mencionadas.length === 0 || !PATRON_DURACION.test(texto);
  const pedirPreguntas =
    texto.includes(MARCA_SIN_FIN) || (!hayAlarma && esAmbigua);

  if (pedirPreguntas) {
    const numeroRonda = entrada.rondas.length + 1;
    return {
      suficienteInformacion: false,
      casoComplejo: false,
      idioma,
      resumenSintomas,
      preguntasSeguimiento: PREGUNTAS_EJEMPLO[idioma === "en" ? "en" : "es"].map(
        (p) => ({ ...p, texto: `(${numeroRonda}) ${p.texto}` }),
      ),
      sintomas,
    };
  }

  const [mencionada = ESPECIALIDAD_POR_DEFECTO, ...otras] = mencionadas;
  // Mejora 1: con la edad de un niño se prueba la derivación a Pediatría
  const esNino =
    entrada.edad !== undefined &&
    entrada.edad < EDAD_PEDIATRIA_SIMULADO &&
    entrada.especialidades.includes("Pediatría");
  const especialidad = esNino ? "Pediatría" : mencionada;
  return {
    suficienteInformacion: true,
    idioma,
    resumenSintomas,
    sintomas,
    especialidad,
    nivelUrgencia: hayAlarma ? "emergencia" : "medio",
    motivoDerivacion:
      idioma === "en"
        ? `(Simulated) Based on what you described, ${especialidad} is the most suitable specialty.`
        : `(Simulado) Por lo que describiste, ${especialidad} es la especialidad más adecuada para evaluarte.`,
    especialidadesAlternativas: otras.map((nombre, i) => ({
      especialidad: nombre,
      correspondencia: i === 0 ? "alta" : "media",
    })),
    consultaRelacionada: relacionSimulada(entrada, especialidad, texto, idioma),
  };
}
