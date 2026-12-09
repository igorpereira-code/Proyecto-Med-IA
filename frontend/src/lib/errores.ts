/**
 * Mensaje para mostrar al usuario a partir de un error de axios.
 * Sin respuesta del servidor = problema de conexión (HU-033 CA-2: mensaje amigable).
 */
export function mensajeDeError(err: unknown, porDefecto: string): string {
  const error = err as { response?: { data?: { message?: string } } };
  if (!error?.response)
    return "No se pudo conectar con el servidor. Verifica tu conexión e intenta de nuevo.";
  return error.response.data?.message ?? porDefecto;
}

/** Código que el backend agrega a algunos errores (ej.: 'CORREO_NO_VERIFICADO'). */
export function codigoDeError(err: unknown): string | undefined {
  return (err as { response?: { data?: { codigo?: string } } })?.response?.data
    ?.codigo;
}
