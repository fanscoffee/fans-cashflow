import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"

// Configuración separada: la suite habitual nunca arranca ni consulta una base.
const target = process.env.AUTH_RATE_LIMIT_TEST_DATABASE_URL
if (!target) throw new Error("Usa pnpm test:postgres:local para crear una base desechable local")
const url = new URL(target)
if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
  !/^\/fans_auth_security_test_[a-f0-9]+$/.test(url.pathname) || !url.port) {
  throw new Error("Las pruebas PostgreSQL solo admiten una base desechable en 127.0.0.1")
}

Object.assign(process.env, {
  DATABASE_URL: target, DIRECT_URL: target,
  SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_SUPABASE_URL: "",
  AUTH_RATE_LIMIT_BACKEND: "postgres", PASSKEY_BROWSER_BINDING: "off",
})

export default defineConfig({
  envDir: false,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/postgres/**/*.test.ts"],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 15000,
    hookTimeout: 15000,
  },
})
