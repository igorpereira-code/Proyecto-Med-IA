export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? "7d";
export const SALT_ROUNDS = 12;
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MINUTES = 15;
export const DEFAULT_DAILY_LIMIT = 5;
export const MAX_TRIAGE_ROUNDS = 3;
export const CONFIG_KEY_DAILY_LIMIT = "limite_consultas_diarias";
// ─── IA ───────────────────────────────────────────────────────────────────────
export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
export const IA_TIMEOUT_MS = 15_000;
export const IA_MAX_REINTENTOS_RED = 1;
export const IA_MAX_INTENTOS_FORMATO = 2;
export const MAX_PREGUNTAS_POR_RONDA = 5;
export const PREGUNTAS_RECOMENDADAS = 3; // lo que se le pide a la IA; MAX_PREGUNTAS_POR_RONDA es el tope duro
export const ESPECIALIDAD_POR_DEFECTO = "Medicina General";
// Modo simulado (para pruebas sin consumir la API real de OpenAI)
export const IA_MODO_SIMULADO = process.env.IA_MODO_SIMULADO === "true";
export const IA_SIMULADO_LATENCIA_MS = 800; // imita la demora real (sirve para el indicador de carga)
// ─── Triage ───────────────────────────────────────────────────────────────────
export const MIN_LONGITUD_DESCRIPCION = 10;
export const MAX_LONGITUD_DESCRIPCION = 2000;
export const MAX_LONGITUD_SESION_ID = 100;
export const URGENCIA_CASO_COMPLEJO = "medio" as const;
export const PREFIJO_MOTIVO_CASO_COMPLEJO =
  "Derivación automática - caso complejo";
export const MOTIVO_CASO_COMPLEJO =
  `${PREFIJO_MOTIVO_CASO_COMPLEJO}: tus síntomas necesitan una evaluación presencial ` +
  "para poder aclararlos. Te recomendamos acudir a Medicina General.";

//
export const MAX_LONGITUD_RESPUESTA = 500;

export const MAX_MEDICOS_SUGERIDOS = 5;
export const MAX_ESPECIALIDADES_ALTERNATIVAS = 2; // HU-057
export const MAX_ITEMS_RESUMEN = 5; // HU-055: "Entendí que tienes: …"
export const MENSAJE_IDIOMA_NO_SOPORTADO =
  "Med-IA opera en español e inglés; por favor, reformula tu consulta."; // HU-054

// Mejora 1 (triage guiado): preguntas con opciones. La respuesta se sigue guardando
// como texto ("Sí", "7/10", "Fiebre, Náuseas", "Sí — desde ayer"); el frontend usa los mismos valores.
export const RESPUESTA_NO_SE = "No estoy seguro/a";
export const SEPARADOR_DETALLE_RESPUESTA = " — "; // "Sí — desde ayer"
export const SEPARADOR_OPCIONES_RESPUESTA = ", "; // opción múltiple: "Fiebre, Náuseas"
export const OPCIONES_SI_NO = ["Sí", "No"];
export const MIN_OPCIONES_PREGUNTA = 2;
export const MAX_OPCIONES_PREGUNTA = 6;
export const MAX_LONGITUD_OPCION = 60;
export const ESCALA_MAXIMA = 10; // escala de intensidad: de 1 a 10
export const EDAD_MAXIMA_PACIENTE = 120;

// ─── Admin ────────────────────────────────────────────────────────────────────
export const MAX_CONSULTAS_RECIENTES_ADMIN = 20; // también es el tamaño de página de la sección Consultas

// ─── Perfil ───────────────────────────────────────────────────────────────────
export const MIN_LONGITUD_NOMBRE = 2;
export const MAX_LONGITUD_NOMBRE = 100;
export const MIN_LONGITUD_PASSWORD = 8;

export const DIAS_GRAFICO_CONSULTAS = 7;

// Consultas completadas anteriores que se envían a la IA como contexto (HU-014, HU-056)
export const MAX_CONSULTAS_HISTORIAL_IA = 5; // Mejora 3: antes 3
export const PREFIJO_CODIGO_HISTORIAL_IA = "C"; // la IA ve C1…C5, nunca los id reales
export const MIN_LONGITUD_EXPLICACION_RELACION = 10;
export const MAX_LONGITUD_EXPLICACION_RELACION = 300;
export const MESES_HISTORIAL_RECIENTE = 6; // las más antiguas pesan menos para la IA (HU-014 CA-3)

// ─── Médicos y especialidades ─────────────────────────────────────────────────
export const MIN_LONGITUD_DESCRIPCION_MEDICO = 10;
export const MAX_LONGITUD_DESCRIPCION_MEDICO = 500;
export const MIN_LONGITUD_TELEFONO = 7;
export const MAX_LONGITUD_TELEFONO = 15;
export const LONGITUD_PASSWORD_TEMPORAL = 10;
export const MAX_LONGITUD_NOMBRE_ESPECIALIDAD = 60;
export const MIN_LONGITUD_DESCRIPCION_ESPECIALIDAD = 10;
export const MAX_LONGITUD_DESCRIPCION_ESPECIALIDAD = 300;
export const MAX_LIMITE_DIARIO = 100;

// ─── Perfil, horario y sugerencia de médicos (Mejora 2) ──────────────────────
export const ZONA_HORARIA_BOLIVIA = "America/La_Paz"; // el servidor de Render está en UTC
export const IDIOMAS_MEDICO = [
  "Español",
  "Inglés",
  "Quechua",
  "Aymara",
  "Guaraní",
  "Portugués",
] as const;
export const MAX_LONGITUD_FORMACION = 200;
export const MAX_ANIOS_EXPERIENCIA = 60;
export const MAX_AREAS_ATENCION = 8;
export const MIN_LONGITUD_AREA_ATENCION = 3;
export const MAX_LONGITUD_AREA_ATENCION = 40;
export const MIN_AREAS_PERFIL_COMPLETO = 3; // para la completitud del perfil
export const MAX_BLOQUES_HORARIO_POR_DIA = 4;
export const DIAS_ROTACION_SUGERENCIAS = 30; // rotación justa: menos sugerido en estos días, primero
export const DIAS_ATENCION_URGENCIA_MEDIA = 3; // urgencia media: primero los que atienden en estos días
export const SEMANAS_ESTADISTICAS_MEDICO = 8;

// ─── Consultas del admin, reportes y estadísticas (Sprint 4) ─────────────────
export const MAX_CONSULTAS_EXPORTACION = 1000; // tope de filas al exportar CSV/PDF (HU-068)
export const MAX_MEDICOS_RANKING = 10; // HU-069
export const DIAS_PERIODO_POR_DEFECTO = 30; // "último mes" en ranking y estadísticas
export const MAX_BYTES_FOTO_MEDICO = 64 * 1024; // foto ya recortada a 256×256 (HU-060)
// ─── Enlaces por correo (HU-004, HU-044) ──────────────────────────────────────
export const HORAS_VIGENCIA_TOKEN_CORREO = 24;
export const MINUTOS_ENTRE_CORREOS = 2; // evita usar el formulario para llenar el buzón de alguien
// ─── Verificación en dos pasos (HU-046) ───────────────────────────────────────
export const MINUTOS_VIGENCIA_CODIGO_2FA = 10;
export const MAX_INTENTOS_2FA = 3;
export const CANTIDAD_CODIGOS_RECUPERACION = 8;
// ─── Registro de accesos (HU-047) ─────────────────────────────────────────────
export const MAX_ACCESOS_POR_PAGINA = 25;
export const MAX_ACCESOS_EXPORTACION = 2000; // tope de filas al exportar CSV
export const MAX_ACCESOS_DETALLE_IP = 20; // últimos accesos que muestra el detalle de una IP
// ─── Cuenta eliminada que vuelve (HU-048) ─────────────────────────────────────
export const CODIGO_CUENTA_ELIMINADA = "CUENTA_ELIMINADA";
export const MENSAJE_CUENTA_ELIMINADA =
  "Esta cuenta fue eliminada. Si quieres volver, crea una cuenta nueva con este mismo correo.";
// ─── Cuenta desactivada por el administrador (HU-007) ─────────────────────────
export const CODIGO_CUENTA_DESACTIVADA = "CUENTA_DESACTIVADA";
export const MENSAJE_CUENTA_DESACTIVADA =
  "Tu cuenta fue deshabilitada por un administrador. Comunícate con el administrador para reactivarla.";

// ─── Historial del paciente (Mejora 3) ────────────────────────────────────────
export const CONSULTAS_HISTORIAL_POR_PAGINA = 10;
export const MAX_CONSULTAS_HISTORIAL_POR_PAGINA = 50;
export const MAX_CONSULTAS_HISTORIAL_EXPORTACION = 500;
export const MESES_RESUMEN_URGENCIAS = 6; // gráfico "urgencias por mes" de Mi resumen
export const DIAS_VENTANA_RECURRENCIA = 90; // aviso: misma especialidad varias veces en este período
export const MIN_CONSULTAS_RECURRENCIA = 3;

export const MAX_LONGITUD_RESUMEN_HISTORIAL_IA = 200; // resumen de cada consulta anterior en el mensaje
