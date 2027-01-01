import { execFileSync, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// No lee .env, instala programas, pausa proyectos ni toca contenedores ajenos.
const run = (args, options = {}) => execFileSync("docker", args, {
  encoding: "utf8", timeout: 120000, ...options,
})
let compose
let environment
let started = false
let status = 1
try {
  const endpoint = process.env.DOCKER_HOST || JSON.parse(
    run(["context", "inspect", "--format", "{{json .Endpoints.docker.Host}}"]).trim(),
  )
  if (!endpoint.startsWith("unix://")) throw new Error("Se requiere Docker local; no se admite un daemon remoto")
  const docker = ["--host", endpoint]
  environment = { ...process.env }
  delete environment.DOCKER_CONTEXT
  run([...docker, "info", "--format", "{{.ServerVersion}}"], { env: environment })

  const id = randomBytes(6).toString("hex")
  const database = `fans_auth_security_test_${id}`
  const password = randomBytes(24).toString("hex")
  const parent = join(tmpdir(), "opencode")
  mkdirSync(parent, { recursive: true })
  const directory = mkdtempSync(join(parent, "postgres-security-"))
  const file = join(directory, "compose.yml")
  const report = join(directory, "vitest.json")
  environment.AUTH_RATE_LIMIT_LOCAL_PASSWORD = password
  environment.AUTH_RATE_LIMIT_LOCAL_DATABASE = database
  writeFileSync(file, `services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: "\${AUTH_RATE_LIMIT_LOCAL_PASSWORD}"
      POSTGRES_DB: "\${AUTH_RATE_LIMIT_LOCAL_DATABASE}"
    ports:
      - "127.0.0.1::5432"
    tmpfs:
      - /var/lib/postgresql/data:rw,nosuid,noexec
    mem_limit: 512m
    cpus: 1
    pids_limit: 128
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d $$POSTGRES_DB"]
      interval: 1s
      timeout: 3s
      retries: 45
`, { mode: 0o600 })
  compose = [...docker, "compose", "-f", file, "-p", `fans-auth-test-${id}`]
  console.log("Creando PostgreSQL 17 temporal en Docker local, sin datos reales.")
  started = true
  run([...compose, "up", "--wait", "--quiet-pull"], { env: environment, stdio: "inherit" })
  const port = run([...compose, "port", "db", "5432"], { env: environment }).trim()
  const match = /^127\.0\.0\.1:(\d+)$/.exec(port)
  if (!match) throw new Error("El puerto de pruebas debe estar limitado a 127.0.0.1")
  const target = `postgresql://postgres:${password}@127.0.0.1:${match[1]}/${database}`
  const container = run([...compose, "ps", "-q", "db"], { env: environment }).trim()
  if (!/^[a-f0-9]{12,64}$/.test(container)) throw new Error("Contenedor local de pruebas no identificado")
  const version = run([...compose, "exec", "-T", "db", "psql", "-U", "postgres", "-d", database, "-Atc", "SELECT version()"], { env: environment }).trim()
  const image = run([...docker, "image", "inspect", "postgres:17", "--format", "{{index .RepoDigests 0}}"], { env: environment }).trim()
  writeFileSync(join(directory, "postgres-version.txt"), `${version}\n${image}\n`)
  console.log(version)
  const result = spawnSync("pnpm", [
    "test:postgres", "--reporter=json", `--outputFile=${report}`,
  ], {
    stdio: "inherit", timeout: 120000,
    env: {
      ...environment, AUTH_RATE_LIMIT_TEST_DATABASE_URL: target,
      DATABASE_URL: target, DIRECT_URL: target,
      SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_SUPABASE_URL: "",
      TEST_POSTGRES_LOCAL_CONTAINER: container, TEST_POSTGRES_LOCAL_DOCKER_HOST: endpoint,
    },
  })
  if (result.error) throw result.error
  status = result.status ?? 1
  if (existsSync(report)) {
    const summary = JSON.parse(readFileSync(report, "utf8"))
    console.log(`Pruebas SQL: ${summary.numPassedTests} aprobadas, ${summary.numFailedTests} fallidas.`)
    if (!summary.success) for (const file of summary.testResults || []) {
      for (const test of file.assertionResults || []) if (test.status === "failed") console.error(`Fallo: ${test.fullName}`)
    }
  }
  console.log(`Informe privado de la prueba: ${report}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : "No se pudo completar la prueba local")
  console.error("Comprueba que Docker Desktop esté abierto. No se instalará nada automáticamente.")
} finally {
  if (started && compose) {
    try {
      run([...compose, "down", "--remove-orphans"], { env: environment, stdio: "inherit" })
      console.log("Contenedor temporal retirado; sus datos estaban en tmpfs.")
    } catch {
      status = 1
      console.error("No se pudo retirar el contenedor temporal. Revisa solo el proyecto Docker fans-auth-test de esta ejecución.")
    }
  }
}
process.exitCode = status
