"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/auth.service";
import { mensajeDeError, codigoDeError } from "@/lib/errores";
import {
  RUTA_LOGIN_TRAS_REGISTRO,
  RUTA_LOGIN_TRAS_REGISTRO_DE_VUELTA,
  vuelveTrasEliminarCuenta,
  correoBienvenidaMedico,
  rutaInicioPorRol,
  vieneDeRegistroExitoso,
  recordarCorreoRegistrado,
  consumirCorreoRegistrado,
} from "@/lib/flujoAuth";
import {
  Shield,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import Link from "next/link";
import Paso2FA from "./Paso2FA";
import type { Desafio2FA } from "@/services/auth.service";
import BotonGoogle from "./BotonGoogle";

type TabActiva = "login" | "registro";

type CampoLogin = "correo" | "password";
type CampoRegistro =
  | "nombre"
  | "correo"
  | "password"
  | "confirmar"
  | "terminos";
type ErroresLogin = Partial<Record<CampoLogin, string>>;
type ErroresRegistro = Partial<Record<CampoRegistro, string>>;

// Mismas reglas que valida el backend (HU-001 CA-3, HU-033)
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_LONGITUD_NOMBRE = 2;
const MIN_LONGITUD_PASSWORD = 8;

const FUERZA_PASSWORD: { min: number; etiqueta: string; color: string }[] = [
  { min: 0, etiqueta: "", color: "bg-gray-200" },
  { min: 1, etiqueta: "Débil", color: "bg-red-400" },
  { min: 3, etiqueta: "Media", color: "bg-amber-400" },
  { min: 5, etiqueta: "Fuerte", color: "bg-green-500" },
];

function calcularFuerzaPassword(password: string): number {
  let puntaje = 0;
  if (password.length >= 8) puntaje++;
  if (password.length >= 12) puntaje++;
  if (/[A-Z]/.test(password)) puntaje++;
  if (/[0-9]/.test(password)) puntaje++;
  if (/[^A-Za-z0-9]/.test(password)) puntaje++;
  return puntaje;
}

function nivelFuerza(puntaje: number) {
  if (puntaje >= 5) return FUERZA_PASSWORD[3];
  if (puntaje >= 3) return FUERZA_PASSWORD[2];
  if (puntaje >= 1) return FUERZA_PASSWORD[1];
  return FUERZA_PASSWORD[0];
}

// ── Validaciones del lado del cliente ─────────────────────────────────────────

function validarCorreo(correo: string): string | undefined {
  if (!correo.trim()) return "Ingresa tu correo electrónico.";
  if (!REGEX_CORREO.test(correo.trim()))
    return "Ingresa un correo electrónico válido (ej. nombre@correo.com).";
  return undefined;
}

function validarLogin(correo: string, password: string): ErroresLogin {
  const errores: ErroresLogin = {};
  const errorCorreo = validarCorreo(correo);
  if (errorCorreo) errores.correo = errorCorreo;
  if (!password) errores.password = "Ingresa tu contraseña.";
  return errores;
}

function validarRegistro(datos: {
  nombre: string;
  correo: string;
  password: string;
  confirmar: string;
  aceptaTerminos: boolean;
}): ErroresRegistro {
  const errores: ErroresRegistro = {};

  if (!datos.nombre.trim()) {
    errores.nombre = "Ingresa tu nombre completo.";
  } else if (datos.nombre.trim().length < MIN_LONGITUD_NOMBRE) {
    errores.nombre = `El nombre debe tener al menos ${MIN_LONGITUD_NOMBRE} caracteres.`;
  }

  const errorCorreo = validarCorreo(datos.correo);
  if (errorCorreo) errores.correo = errorCorreo;

  if (!datos.password) {
    errores.password = "Ingresa una contraseña.";
  } else if (
    datos.password.length < MIN_LONGITUD_PASSWORD ||
    !/[A-Za-z]/.test(datos.password) ||
    !/\d/.test(datos.password)
  ) {
    errores.password = `La contraseña debe tener al menos ${MIN_LONGITUD_PASSWORD} caracteres, una letra y un número.`;
  }

  if (!datos.confirmar) {
    errores.confirmar = "Confirma tu contraseña.";
  } else if (datos.password !== datos.confirmar) {
    errores.confirmar = "Las contraseñas no coinciden.";
  }

  if (!datos.aceptaTerminos)
    errores.terminos = "Debes aceptar los términos y condiciones.";

  return errores;
}

// ── Campo de texto ────────────────────────────────────────────────────────────

interface InputFieldProps {
  id: string;
  icono: React.ReactNode;
  tipo: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
  autoComplete?: string;
  accionDerecha?: React.ReactNode;
}

function InputField({
  id,
  icono,
  tipo,
  placeholder,
  value,
  onChange,
  disabled,
  error,
  autoComplete,
  accionDerecha,
}: InputFieldProps) {
  return (
    <div>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
          {icono}
        </span>
        <input
          id={id}
          type={tipo}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full border rounded-xl px-4 py-3 pl-11
                     text-sm text-gray-800 placeholder-gray-400
                     focus:outline-none focus:ring-2 focus:border-transparent
                     disabled:bg-gray-50 disabled:text-gray-400 ${
                       error
                         ? "border-red-300 focus:ring-red-400"
                         : "border-gray-200 focus:ring-primary"
                     }`}
        />
        {accionDerecha && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2">
            {accionDerecha}
          </span>
        )}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs text-red-600 mt-1.5 ml-1"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ── Formulario ────────────────────────────────────────────────────────────────

export default function AuthForm({
  tabInicial = "login",
}: {
  tabInicial?: TabActiva;
}) {
  const router = useRouter();
  const { usuario, guardarSesion, cargando: cargandoSesion } = useAuth();
  const [tab, setTab] = useState<TabActiva>(tabInicial);
  const [cargando, setCargando] = useState(false);
  // Error del servidor: permanece visible hasta que el usuario corrige un campo,
  // vuelve a enviar el formulario o cambia de pestaña.
  const [error, setError] = useState<string | null>(null);
  // HU-044: correo del paciente que debe verificar su cuenta (muestra "Reenviar enlace")
  const [correoSinVerificar, setCorreoSinVerificar] = useState<string | null>(
    null,
  );
  const [reenvioVerificacion, setReenvioVerificacion] = useState<
    "inactivo" | "enviando" | "enviado"
  >("inactivo");
  // HU-046: segundo paso del login del médico con verificación en dos pasos
  const [desafio2FA, setDesafio2FA] = useState<Desafio2FA | null>(null);

  // Tras un registro exitoso solo se muestra el inicio de sesión (HU-001 CA-5)
  const [registroExitoso, setRegistroExitoso] = useState(false);
  // HU-048: quien eliminó su cuenta y se registra de nuevo recibe una bienvenida de vuelta
  const [deVuelta, setDeVuelta] = useState(false);
  // HU-048: correo de una cuenta eliminada con el que intentó iniciar sesión
  const [correoEliminado, setCorreoEliminado] = useState<string | null>(null);
  // HU-018: el médico llega desde su correo de bienvenida
  const [bienvenidaMedico, setBienvenidaMedico] = useState(false);

  // Login
  const [correoLogin, setCorreoLogin] = useState("");
  const [passwordLogin, setPasswordLogin] = useState("");
  const [verPasswordLogin, setVerPasswordLogin] = useState(false);
  const [recordarme, setRecordarme] = useState(false);
  const [erroresLogin, setErroresLogin] = useState<ErroresLogin>({});

  // Registro
  const [nombre, setNombre] = useState("");
  const [correoReg, setCorreoReg] = useState("");
  const [passwordReg, setPasswordReg] = useState("");
  const [verPasswordReg, setVerPasswordReg] = useState(false);
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [erroresRegistro, setErroresRegistro] = useState<ErroresRegistro>({});

  const fuerzaPassword = calcularFuerzaPassword(passwordReg);
  const nivelActual = nivelFuerza(fuerzaPassword);

  // Si se llega desde un registro exitoso, mostrar solo el login con el correo precargado
  useEffect(() => {
    if (!vieneDeRegistroExitoso()) return;
    setRegistroExitoso(true);
    setDeVuelta(vuelveTrasEliminarCuenta());
    setTab("login");
    const correo = consumirCorreoRegistrado();
    if (correo) setCorreoLogin(correo);
  }, []);

  // HU-018: si llega desde el correo de bienvenida del médico, solo ve el login con su correo cargado
  useEffect(() => {
    const correo = correoBienvenidaMedico();
    if (correo === null) return;
    setBienvenidaMedico(true);
    setTab("login");
    if (correo) setCorreoLogin(correo);
  }, []);

  // Un usuario con sesión activa no necesita ver login ni registro: va a su inicio según el rol
  useEffect(() => {
    if (!cargandoSesion && usuario)
      router.replace(rutaInicioPorRol(usuario.rol));
  }, [cargandoSesion, usuario, router]);

  // ── Handlers de cambio: limpian solo el error del campo modificado ──────────

  function cambiarCampoLogin(campo: CampoLogin, setter: (v: string) => void) {
    return (valor: string) => {
      setter(valor);
      setError(null);
      setErroresLogin((prev) => ({ ...prev, [campo]: undefined }));
    };
  }

  function cambiarCampoRegistro(
    campo: CampoRegistro,
    setter: (v: string) => void,
  ) {
    return (valor: string) => {
      setter(valor);
      setError(null);
      setErroresRegistro((prev) => ({ ...prev, [campo]: undefined }));
    };
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();

    const errores = validarLogin(correoLogin, passwordLogin);
    setErroresLogin(errores);
    setError(null);
    if (Object.keys(errores).length > 0) return;

    setCargando(true);

    const resultado = await authService
      .login({ correo: correoLogin.trim(), password: passwordLogin })
      .catch((err) => {
        setError(
          mensajeDeError(err, "Credenciales inválidas. Verifica tus datos."),
        );
        const sinVerificar = codigoDeError(err) === "CORREO_NO_VERIFICADO";
        setCorreoSinVerificar(sinVerificar ? correoLogin.trim() : null);
        setReenvioVerificacion("inactivo");
        const eliminada = codigoDeError(err) === "CUENTA_ELIMINADA";
        setCorreoEliminado(eliminada ? correoLogin.trim() : null);
        return null;
      })
      .finally(() => setCargando(false));

    if (!resultado) return;

    // HU-046: el médico con verificación en dos pasos ingresa el código que le llegó por correo
    if ("requiere2FA" in resultado) {
      setDesafio2FA(resultado);
      return;
    }

    guardarSesion(resultado.token, resultado.usuario);
    router.push(rutaInicioPorRol(resultado.usuario.rol)); // HU-039: el médico entra a su panel
  }
  async function handleReenviarVerificacion() {
    if (!correoSinVerificar) return;
    setReenvioVerificacion("enviando");
    // El backend responde lo mismo exista o no la cuenta: no hay error que mostrar
    await authService.reenviarVerificacion(correoSinVerificar).catch(() => {});
    setReenvioVerificacion("enviado");
  }

  async function handleRegistro(e: React.FormEvent) {
    e.preventDefault();

    const errores = validarRegistro({
      nombre,
      correo: correoReg,
      password: passwordReg,
      confirmar: confirmarPassword,
      aceptaTerminos,
    });
    setErroresRegistro(errores);
    setError(null);
    if (Object.keys(errores).length > 0) return;

    setCargando(true);

    const correoNormalizado = correoReg.trim();
    const resultado = await authService
      .register({
        nombre: nombre.trim(),
        correo: correoNormalizado,
        password: passwordReg,
      })
      .catch((err) => {
        setError(
          mensajeDeError(err, "Error al crear la cuenta. Intenta de nuevo."),
        );
        return null;
      })
      .finally(() => setCargando(false));

    if (!resultado) return;

    // Flujo definido: la cuenta se crea y el usuario debe iniciar sesión (no se guarda sesión aquí)
    recordarCorreoRegistrado(correoNormalizado);
    router.replace(
      resultado.deVuelta
        ? RUTA_LOGIN_TRAS_REGISTRO_DE_VUELTA
        : RUTA_LOGIN_TRAS_REGISTRO,
    );
  }

  function cambiarTab(nuevaTab: TabActiva) {
    setTab(nuevaTab);
    setError(null);
    setErroresLogin({});
    setErroresRegistro({});
  }

  const tabsVisibles: TabActiva[] =
    registroExitoso || bienvenidaMedico ? ["login"] : ["login", "registro"];

  // HU-046: segundo paso (después de todos los hooks, por eso va justo antes del render)
  if (desafio2FA) {
    return (
      <Paso2FA
        desafio={desafio2FA}
        onVerificado={(r) => {
          guardarSesion(r.token, r.usuario);
          router.push(rutaInicioPorRol(r.usuario.rol));
        }}
        onVolver={(mensaje) => {
          setDesafio2FA(null);
          setPasswordLogin("");
          setError(mensaje ?? null);
        }}
      />
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-lg w-full max-w-md p-8">
      {/* Logo */}
      <div className="flex flex-col items-center mb-6">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mb-2">
          <Shield className="w-7 h-7 text-white" />
        </div>
        <span className="text-xl font-bold text-primary">MED-IA</span>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-6">
        {tabsVisibles.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => cambiarTab(t)}
            className={`flex-1 pb-3 text-sm font-medium transition-colors ${
              tab === t
                ? "border-b-2 border-primary text-primary"
                : "text-gray-400 hover:text-gray-600"
            }`}
          >
            {t === "login" ? "Iniciar Sesión" : "Registrarse"}
          </button>
        ))}
      </div>

      {/* Registro exitoso */}
      {registroExitoso && tab === "login" && (
        <div className="flex items-start gap-2 bg-green-50 border border-green-200 rounded-xl p-3 mb-4">
          <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-green-700">
            {deVuelta
              ? "¡Qué bueno verte de vuelta! Tu cuenta anterior se eliminó, así que creamos una nueva con tu correo. Te enviamos un correo para verificarla; mientras tanto, ya puedes iniciar sesión."
              : "Tu cuenta fue creada correctamente. Te enviamos un correo para verificarla. Mientras tanto, ya puedes iniciar sesión."}
          </p>
        </div>
      )}

      {/* HU-018: bienvenida del médico que llega desde su correo */}
      {bienvenidaMedico && tab === "login" && (
        <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-xl p-3 mb-4">
          <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-blue-800">
            ¡Bienvenido a Med-IA! Tu cuenta de médico ya está lista. Inicia
            sesión con la contraseña temporal que te llegó por correo o con
            Google, y después cámbiala en Mi perfil.
          </p>
        </div>
      )}

      {/* Error global (servidor) */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
          {/* HU-044: el paciente que no verificó su correo puede pedir otro enlace */}
          {correoSinVerificar &&
            tab === "login" &&
            (reenvioVerificacion === "enviado" ? (
              <p className="text-sm text-green-700 ml-6">
                Te enviamos un enlace nuevo a {correoSinVerificar}. Revisa
                también la carpeta de spam.
              </p>
            ) : (
              <button
                type="button"
                onClick={handleReenviarVerificacion}
                disabled={reenvioVerificacion === "enviando"}
                className="ml-6 text-sm font-medium text-red-700 underline disabled:opacity-50"
              >
                {reenvioVerificacion === "enviando"
                  ? "Enviando..."
                  : "Reenviar enlace de verificación"}
              </button>
            ))}
          {/* HU-048: la cuenta de ese correo fue eliminada: puede crear una nueva */}
          {correoEliminado && tab === "login" && !registroExitoso && (
            <button
              type="button"
              onClick={() => {
                const correo = correoEliminado;
                cambiarTab("registro");
                setCorreoReg(correo);
                setCorreoEliminado(null);
              }}
              className="ml-6 text-sm font-medium text-red-700 underline"
            >
              Crear una cuenta nueva con este correo
            </button>
          )}
        </div>
      )}

      {/* ── Formulario Login ─────────────────────────────────────────────── */}
      {tab === "login" && (
        <form onSubmit={handleLogin} noValidate className="space-y-4">
          <InputField
            id="login-correo"
            icono={<Mail className="w-4 h-4" />}
            tipo="email"
            placeholder="Correo electrónico"
            value={correoLogin}
            onChange={cambiarCampoLogin("correo", setCorreoLogin)}
            disabled={cargando}
            error={erroresLogin.correo}
            autoComplete="email"
          />
          <InputField
            id="login-password"
            icono={<Lock className="w-4 h-4" />}
            tipo={verPasswordLogin ? "text" : "password"}
            placeholder="Contraseña"
            value={passwordLogin}
            onChange={cambiarCampoLogin("password", setPasswordLogin)}
            disabled={cargando}
            error={erroresLogin.password}
            autoComplete="current-password"
            accionDerecha={
              <button
                type="button"
                onClick={() => setVerPasswordLogin(!verPasswordLogin)}
                className="text-gray-400 hover:text-gray-600"
              >
                {verPasswordLogin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            }
          />

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={recordarme}
              onChange={(e) => setRecordarme(e.target.checked)}
              className="w-4 h-4 accent-primary rounded"
            />
            <span className="text-sm text-gray-600">Recordarme</span>
          </label>

          <button
            type="submit"
            disabled={cargando}
            className="w-full bg-accent text-white font-semibold py-3 rounded-xl
                       hover:bg-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cargando ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Ingresando...
              </span>
            ) : (
              "Ingresar"
            )}
          </button>

          <Link
            href="/recuperar"
            className="block text-center text-sm text-accent hover:underline"
          >
            ¿Olvidaste tu contraseña?
          </Link>

          <div className="relative flex items-center gap-3">
            <div className="flex-1 border-t border-gray-200" />
            <span className="text-xs text-gray-400">o</span>
            <div className="flex-1 border-t border-gray-200" />
          </div>

          <BotonGoogle />
        </form>
      )}

      {/* ── Formulario Registro ──────────────────────────────────────────── */}
      {tab === "registro" && (
        <form onSubmit={handleRegistro} noValidate className="space-y-4">
          <InputField
            id="registro-nombre"
            icono={<User className="w-4 h-4" />}
            tipo="text"
            placeholder="Nombre completo"
            value={nombre}
            onChange={cambiarCampoRegistro("nombre", setNombre)}
            disabled={cargando}
            error={erroresRegistro.nombre}
            autoComplete="name"
          />
          <InputField
            id="registro-correo"
            icono={<Mail className="w-4 h-4" />}
            tipo="email"
            placeholder="Correo electrónico"
            value={correoReg}
            onChange={cambiarCampoRegistro("correo", setCorreoReg)}
            disabled={cargando}
            error={erroresRegistro.correo}
            autoComplete="email"
          />
          <div className="space-y-1.5">
            <InputField
              id="registro-password"
              icono={<Lock className="w-4 h-4" />}
              tipo={verPasswordReg ? "text" : "password"}
              placeholder="Contraseña"
              value={passwordReg}
              onChange={cambiarCampoRegistro("password", setPasswordReg)}
              disabled={cargando}
              error={erroresRegistro.password}
              autoComplete="new-password"
              accionDerecha={
                <button
                  type="button"
                  onClick={() => setVerPasswordReg(!verPasswordReg)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  {verPasswordReg ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              }
            />
            {/* Barra de fuerza */}
            {passwordReg.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex gap-1 flex-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-all ${
                        i <= fuerzaPassword ? nivelActual.color : "bg-gray-200"
                      }`}
                    />
                  ))}
                </div>
                <span
                  className={`text-xs font-medium ${
                    fuerzaPassword >= 5
                      ? "text-green-600"
                      : fuerzaPassword >= 3
                        ? "text-amber-600"
                        : "text-red-500"
                  }`}
                >
                  {nivelActual.etiqueta}
                </span>
              </div>
            )}
          </div>

          <InputField
            id="registro-confirmar"
            icono={<Lock className="w-4 h-4" />}
            tipo="password"
            placeholder="Confirmar contraseña"
            value={confirmarPassword}
            onChange={cambiarCampoRegistro("confirmar", setConfirmarPassword)}
            disabled={cargando}
            error={erroresRegistro.confirmar}
            autoComplete="new-password"
          />

          <div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={aceptaTerminos}
                onChange={(e) => {
                  setAceptaTerminos(e.target.checked);
                  setError(null);
                  setErroresRegistro((prev) => ({
                    ...prev,
                    terminos: undefined,
                  }));
                }}
                className="w-4 h-4 accent-primary rounded"
              />
              <span className="text-sm text-gray-600">
                Acepto los términos y condiciones
              </span>
            </label>
            {erroresRegistro.terminos && (
              <p role="alert" className="text-xs text-red-600 mt-1.5 ml-1">
                {erroresRegistro.terminos}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={cargando}
            className="w-full bg-accent text-white font-semibold py-3 rounded-xl
                       hover:bg-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cargando ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Creando cuenta...
              </span>
            ) : (
              "Crear cuenta"
            )}
          </button>

          <div className="relative flex items-center gap-3">
            <div className="flex-1 border-t border-gray-200" />
            <span className="text-xs text-gray-400">o</span>
            <div className="flex-1 border-t border-gray-200" />
          </div>

          <BotonGoogle />
        </form>
      )}

      {/* Link inferior (no se ofrece registrarse otra vez tras un registro exitoso) */}
      {!registroExitoso && !bienvenidaMedico && (
        <p className="text-center text-sm text-gray-400 mt-6">
          {tab === "login" ? (
            <>
              ¿No tienes cuenta?{" "}
              <button
                type="button"
                onClick={() => cambiarTab("registro")}
                className="text-accent hover:underline font-medium"
              >
                Regístrate gratis
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{" "}
              <button
                type="button"
                onClick={() => cambiarTab("login")}
                className="text-accent hover:underline font-medium"
              >
                Inicia sesión
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
