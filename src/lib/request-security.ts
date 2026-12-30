// SameSite de Auth.js sigue activo. Este control adicional cubre las rutas propias.
// Sin Origin se permite compatibilidad con clientes no navegador; no se confía
// en cabeceras forwarded para decidir qué origen está autorizado.
export function isTrustedMutation(request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method || "GET")) return true
  if (request.headers?.get("sec-fetch-site") === "cross-site") return false
  const origin = request.headers?.get("origin")
  if (!origin) return true
  try {
    const expected = new URL(process.env.NEXTAUTH_URL || request.url).origin
    return new URL(origin).origin === expected && origin !== "null"
  } catch { return false }
}
