// ─── Afinidad entre las áreas de un médico y los síntomas (Mejora 2) ─────────
// Función pura y sin IA: compara palabras por su raíz (las primeras letras),
// así "mareos" coincide con "me mareo al pararme". Ignora lo negado ("sin fiebre").

const LARGO_RAIZ = 5;
const MIN_LARGO_PALABRA = 3;

// Palabras que no dicen nada del motivo de consulta
const PALABRAS_VACIAS = new Set([
  "a",
  "al",
  "algo",
  "con",
  "cuando",
  "de",
  "del",
  "desde",
  "el",
  "en",
  "es",
  "esta",
  "este",
  "estoy",
  "hace",
  "la",
  "las",
  "le",
  "lo",
  "los",
  "mas",
  "me",
  "mi",
  "mis",
  "muy",
  "ni",
  "no",
  "o",
  "para",
  "pero",
  "por",
  "que",
  "se",
  "sin",
  "su",
  "sus",
  "un",
  "una",
  "uno",
  "y",
  "ya",
]);

// Demasiado generales: harían coincidir "dolor de espalda" con "dolor de cabeza"
const PALABRAS_GENERALES = new Set([
  "alta",
  "alto",
  "baja",
  "bajo",
  "cuerpo",
  "dia",
  "dias",
  "dolor",
  "dolores",
  "duele",
  "duelen",
  "fuerte",
  "general",
  "hora",
  "horas",
  "intenso",
  "leve",
  "malestar",
  "molesta",
  "molestia",
  "molestias",
  "mucho",
  "mucha",
  "parte",
  "poco",
  "problema",
  "problemas",
  "semana",
  "semanas",
  "siento",
  "sintoma",
  "sintomas",
  "tengo",
  "zona",
]);

// "Sin fiebre", "niega fiebre", "ni vómitos": lo que sigue no es un síntoma del paciente
const NEGACIONES = new Set([
  "sin",
  "no",
  "ni",
  "niega",
  "niegan",
  "nunca",
  "descarta",
]);
// La negación dura hasta un signo de puntuación o hasta estas palabras: "sin fiebre, pero con mareos"
const FIN_NEGACION = new Set(["pero", "con"]);
const SIGNOS = /^[.,;:!?()]$/;

/** "oídos" → "oido", "pies" → "pie", "meses" → "mes": así el plural corto coincide con el singular */
function singular(palabra: string): string {
  if (palabra.length > 4 && /[^aeiou]es$/.test(palabra))
    return palabra.slice(0, -2);
  if (palabra.length > 3 && palabra.endsWith("s")) return palabra.slice(0, -1);
  return palabra;
}

/** Raíces de las palabras significativas de un texto, sin las que están negadas */
function raices(texto: string): string[] {
  const elementos =
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .match(/[a-zñ]+|[.,;:!?()]/g) ?? [];

  const resultado: string[] = [];
  let negado = false;
  for (const palabra of elementos) {
    if (SIGNOS.test(palabra) || FIN_NEGACION.has(palabra)) {
      negado = false;
    } else if (NEGACIONES.has(palabra)) {
      negado = true;
    } else if (
      !negado &&
      palabra.length >= MIN_LARGO_PALABRA &&
      !PALABRAS_VACIAS.has(palabra) &&
      !PALABRAS_GENERALES.has(palabra)
    ) {
      resultado.push(singular(palabra).slice(0, LARGO_RAIZ));
    }
  }
  return resultado;
}

export interface Afinidad {
  puntaje: number; // cuántas áreas del médico coinciden
  areasCoincidentes: string[];
}

/**
 * Qué áreas de atención del médico aparecen en lo que contó el paciente
 * (los síntomas y el resumen que extrajo la IA). No hace ninguna llamada extra a la IA.
 */
export function calcularAfinidad(
  areasMedico: string[],
  textosPaciente: string[],
): Afinidad {
  const delPaciente = new Set(textosPaciente.flatMap(raices));
  const areasCoincidentes = areasMedico.filter((area) =>
    raices(area).some((raiz) => delPaciente.has(raiz)),
  );
  return { puntaje: areasCoincidentes.length, areasCoincidentes };
}
