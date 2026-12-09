# Med-IA

Sistema web de **orientación médica (triage) con inteligencia artificial**. El paciente describe sus
síntomas en lenguaje natural; la IA hace preguntas de seguimiento, asigna un nivel de urgencia
(semáforo), sugiere la especialidad y muestra médicos de esa especialidad. **No es un diagnóstico.**

Proyecto de Taller de Sistemas de Información · Universidad Católica Boliviana · 4 sprints · 70 historias de usuario
y una etapa final con 3 mejoras (ver [Mejoras de la etapa final](#mejoras-de-la-etapa-final)).

**En producción:** frontend en [proyecto-med-ia.vercel.app](https://proyecto-med-ia.vercel.app) (Vercel) ·
backend en [med-ia-backend.onrender.com](https://med-ia-backend.onrender.com/health) (Render).

## Tecnologías

| Parte    | Stack                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| Backend  | Node.js · Express · TypeScript · Prisma 5 · PostgreSQL (Supabase) · OpenAI (gpt-4o-mini) · Brevo / Nodemailer     |
| Frontend | Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · Axios · jsPDF · Supabase Auth (login con Google) |

```
Proyecto-Med-IA/
├── backend/    API REST (puerto 3001)
└── frontend/   Aplicación web (puerto 3000)
```

## Roles y funcionalidades

- **Paciente anónimo**: triage completo sin cuenta, con el mismo límite diario (por sesión/IP) e invitación a registrarse.
- **Paciente registrado**: registro con verificación de correo o login con Google, bloqueo tras 5 intentos
  fallidos, recuperación de contraseña, triage con historial como contexto y preguntas que se responden tocando
  opciones, confirmación del resumen antes del resultado, reiniciar o cancelar la consulta, especialidades
  alternativas, médicos sugeridos con su horario y estado de atención, historial paginado con filtros, detalle,
  PDF y eliminación de consultas, "Mi resumen" con aviso de recurrencia, seguimiento entre consultas
  relacionadas, resumen en PDF para llevar al médico, correo con el resultado (desactivable), fecha de
  nacimiento, editar nombre, correo y contraseña, y eliminar su cuenta.
- **Médico**: panel propio con perfil profesional (formación, experiencia, idiomas, áreas de atención), foto,
  horario semanal, pausa de atención ("En pausa"), completitud del perfil, estadísticas de derivaciones,
  cambio de contraseña y verificación en dos pasos con códigos de recuperación.
- **Administrador**: dashboard (consultas recientes por urgencia, médicos que atienden hoy, gráficos,
  estadísticas por período con exportación CSV/PDF, ranking de médicos), consultas con filtros, detalle con
  seguimiento y exportación, usuarios (búsqueda, orden, paginación, exportación, activar/desactivar, historial
  auditado), médicos, especialidades, límite diario y registro de accesos.

## Mejoras de la etapa final

| Mejora                     | Responsable | Qué agrega                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Triage guiado           | Camilo      | La IA hace preguntas con tipo: sí/no, opción única, opción múltiple, escala 1–10 o texto. El paciente responde tocando opciones (siempre puede elegir "No sé" o agregar un detalle). Se valida cada respuesta según su tipo y se usa la edad del paciente (Pediatría, urgencia en bebés y mayores).                                                                      |
| 2. Médicos                 | Valeria     | Perfil profesional, horario semanal (los bloques viejos se desactivan, no se borran) y estado de atención según la hora de Bolivia ("Atiende ahora", "Hoy desde…", "En pausa"). Los médicos sugeridos se ordenan por urgencia, horario y afinidad entre sus áreas y los síntomas, turnándose cuando empatan.                                                             |
| 3. Historial y seguimiento | Igor        | Historial paginado y filtrado en el servidor, exportación de todas las consultas filtradas, "Mi resumen" (totales, especialidad más frecuente, urgencias por mes, aviso si consultó 3 o más veces la misma especialidad en 90 días), relación entre consultas detectada por la IA, bloque "Seguimiento" en el detalle (paciente y admin) y PDF "Resumen para tu médico". |

**Cómo relaciona consultas la IA (Mejora 3):** recibe las últimas 5 consultas completadas del paciente con
códigos `C1`…`C5` (nunca los id reales). Si los síntomas actuales parecen el mismo problema que una de ellas,
devuelve `consultaRelacionada: { codigo, explicacion }`; el backend traduce el código al id con un mapa que solo
contiene consultas de ese paciente, así que no puede vincular datos de otra persona. Es opcional: si la IA no
la envía o viene mal, el veredicto sigue valiendo sin relación.

## Puesta en marcha

Requisitos: Node.js 18 o superior y acceso a la base de datos del equipo.

### Backend

```bash
cd backend
cp .env.example .env          # completar los valores (ver tabla de abajo)
npm install
npx prisma generate
npx prisma migrate status     # ver si falta aplicar alguna migración
npm run dev                   # http://localhost:3001  (GET /health responde "ok")
```

**Base compartida del equipo**: nunca correr `prisma migrate dev` ni `migrate reset` sobre ella (puede
pedir borrar los datos). Si `migrate status` muestra migraciones pendientes, una sola persona ejecuta
`npx prisma migrate deploy`, que solo aplica las que faltan y no borra nada.

**Base nueva y vacía** (por ejemplo, local): `npx prisma migrate deploy` y luego `npm run db:seed`.

### Frontend

```bash
cd frontend
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:3001
npm install
npm run dev                        # http://localhost:3000
```

### Variables de entorno del backend

| Variable                                           | Para qué                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `DIRECT_URL`                       | Conexión a PostgreSQL (Supabase → Connect → ORMs → Prisma)                                                                       |
| `JWT_SECRET`, `JWT_EXPIRES_IN`                     | Firma de las sesiones (una cadena larga y aleatoria)                                                                             |
| `OPENAI_API_KEY`, `OPENAI_MODEL`                   | Análisis de síntomas con la IA                                                                                                   |
| `IA_MODO_SIMULADO`                                 | `true` = IA simulada, sin gastar créditos (útil para desarrollar y para la demo)                                                 |
| `FRONTEND_URL`                                     | CORS y enlaces de los correos                                                                                                    |
| `TRUST_PROXY`                                      | Cantidad de proxies delante del backend: `0` en local, `3` en Render (para que las IP de Accesos sean las reales)                |
| `BREVO_API_KEY`                                    | Envío de correos por la API de Brevo (producción: Render bloquea SMTP en el plan gratis)                                         |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Envío de correos por Gmail con contraseña de aplicación (local)                                                                  |
| `CORREO_REMITENTE`                                 | Remitente de los correos; con Brevo debe ser el remitente verificado                                                             |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`                | Login con Google: el backend valida el token de Supabase Auth                                                                    |
| `CLAVE_HUELLA_CORREO`                              | Huella (HMAC) del correo de las cuentas eliminadas. **La misma en todos los entornos**: si cambia, no se reconoce a quien vuelve |
| `PORT`, `NODE_ENV`                                 | Puerto (3001 por defecto) y entorno                                                                                              |
| `SEED_ADMIN_PASSWORD`, `SEED_MEDICOS_PASSWORD`     | Solo para `npm run db:seed` en una base local                                                                                    |

Los correos salen por Brevo si hay `BREVO_API_KEY`; si no, por Gmail si hay `SMTP_USER`. Si no hay
ninguna de las dos, los correos (verificación, recuperación, código 2FA, avisos) **se imprimen en la
consola del backend** con sus enlaces: el sistema funciona igual en desarrollo.

### Variables de entorno del frontend

| Variable                                                    | Para qué                                           |
| ----------------------------------------------------------- | -------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`                                       | URL del backend (`http://localhost:3001` en local) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Login con Google (Supabase Auth, flujo PKCE)       |

Los valores reales del `.env` se comparten solo por privado y nunca se suben al repositorio.

### Cuentas de prueba (solo en una base local, después de `npm run db:seed`)

| Rol           | Correo                                            | Contraseña                         |
| ------------- | ------------------------------------------------- | ---------------------------------- |
| Administrador | `admin@med-ia.bo`                                 | `SEED_ADMIN_PASSWORD` del `.env`   |
| Médicos       | `ana.rojas@med-ia.bo`, `luis.mamani@med-ia.bo`, … | `SEED_MEDICOS_PASSWORD` del `.env` |

Si esas variables no están, el seed genera contraseñas aleatorias y las muestra una sola vez en la consola.
**Nunca ejecutes el seed contra la base de producción.** En producción, las cuentas demo no tienen una
contraseña conocida: para probar el panel del médico, el administrador crea un médico con un correo real.

## Scripts

| Dónde    | Comando                                            | Qué hace                                           |
| -------- | -------------------------------------------------- | -------------------------------------------------- |
| backend  | `npm run dev`                                      | Servidor con recarga automática                    |
| backend  | `npm run build` / `npm start`                      | Compila a `dist/` y lo ejecuta                     |
| backend  | `npx tsc --noEmit`                                 | Revisa los tipos sin compilar                      |
| backend  | `npx ts-node src/scripts/probarCorreo.ts <correo>` | Envía un correo de prueba                          |
| backend  | `npx ts-node src/scripts/probarIA.ts`              | Prueba casos del análisis con la IA                |
| frontend | `npm run dev`                                      | Aplicación en modo desarrollo                      |
| frontend | `npm run build` / `npm start`                      | Compila y revisa tipos; sirve la versión compilada |

## Arquitectura del backend

Cada módulo vive en `src/modules/<nombre>/`: `*.routes.ts` (rutas y middlewares), `*.controller.ts`
(valida la entrada y responde) y `*.service.ts` (lógica y acceso a la base).

- Errores: los servicios lanzan `AppError` (`notFound`, `badRequest`, `conflict`…) y `globalErrorHandler`
  responde `{ success: false, message }`. `express-async-errors` lleva los errores async al handler, así
  que no hace falta try/catch en los controllers.
- Sesión: JWT con `token_version`; cerrar sesión, cambiar o restablecer la contraseña invalidan los tokens
  anteriores. `requireAuth` también rechaza cuentas desactivadas.
- Correos: `src/shared/correo.ts` (Brevo, Gmail o consola; nunca lanza error; registra cada envío en
  `NotificacionEmail`) y `src/shared/plantillaCorreo.ts`.
- Borrado lógico: no se borran filas. Las consultas eliminadas se ocultan (`oculta_paciente`) y las
  cuentas eliminadas se marcan con `eliminado_en` y se anonimizan (también en `IntentoLogin` y
  `NotificacionEmail`), así el registro de accesos y las estadísticas se conservan.
- Migraciones: se generan con `prisma migrate diff` contra la base y las aplica una sola persona con
  `migrate deploy`. Todas solo agregan columnas o tablas, así que no rompen la versión en producción.
- IA: `ia.service.ts` arma el prompt por secciones (preguntas, historial, veredicto y reglas comunes) y valida la
  respuesta con zod. `IA_MODO_SIMULADO=true` usa `ia.simulado.ts`, que imita cada camino del flujo (marcas
  `[complejo]`, `[sin_fin]`, `[otro_idioma]`, `[sin_relacion]` en el texto del paciente).
- Auditoría: las acciones del administrador sobre datos de pacientes, estados de cuentas y configuración
  quedan en `AuditoriaAcceso`; los intentos de login, en `IntentoLogin`.

### Endpoints principales

| Módulo            | Rutas                                                                                                                                                                                                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/auth`           | `POST register, login, logout, recuperar, restablecer, verificar, reenviar-verificacion, 2fa`                                                                                                                                                                                                               |
| `/consultas`      | `POST /` · `GET /:id` · `POST /:id/rondas/:idRonda/respuestas` · `PATCH /:id/respuestas/:idPr` · `POST /:id/confirmar` · `POST /:id/reiniciar` · `PATCH /:id/cancelar` · `DELETE /:id` · `GET /historial` (paginado, con filtros) · `GET /historial/exportar` · `GET /historial/resumen` · `GET /restantes` |
| `/usuarios`       | `GET/PATCH/DELETE /perfil` · `PATCH /perfil/doble-factor`                                                                                                                                                                                                                                                   |
| `/medicos`        | `GET /especialidad/:id` · `GET /:id` · perfil, foto, disponibilidad, horario (`GET/PUT /perfil/horarios`) y estadísticas del médico · CRUD del administrador                                                                                                                                                |
| `/especialidades` | `GET /` · `POST`, `PATCH /:id`, `DELETE /:id` (administrador)                                                                                                                                                                                                                                               |
| `/admin`          | `dashboard`, `estadisticas`, `estadisticas/periodo`, `consultas`, `ranking-medicos`, `usuarios`, `configuracion`, `accesos`                                                                                                                                                                                 |

## Despliegue

| Parte         | Servicio          | Notas                                                                                                       |
| ------------- | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Frontend      | Vercel            | Se despliega solo con cada cambio en `main`                                                                 |
| Backend       | Render (gratis)   | Se despliega solo con cada cambio en `main`. Se duerme tras 15 min sin uso: la primera petición tarda ~50 s |
| Base de datos | Supabase (gratis) | Se pausa tras ~7 días sin actividad; se reanuda desde su panel con "Resume project"                         |
| Correos       | Brevo (API HTTP)  | Render bloquea SMTP en el plan gratis                                                                       |

Las migraciones no se aplican en el despliegue: se aplican antes con `npx prisma migrate deploy` (ver
[Backend](#backend)).
