export interface ModuleDefinition {
  readonly requires: readonly string[]
  readonly capabilities: readonly string[]
}

export type ModuleCatalog = Readonly<Record<string, ModuleDefinition>>
export type ModuleId<C extends ModuleCatalog> = Extract<keyof C, string>
export type CapabilityId<C extends ModuleCatalog> = C[keyof C]["capabilities"][number]

export interface CustomerGrant<M extends string, K extends string> {
  readonly customerId: string
  readonly modules: readonly M[]
  readonly capabilities?: readonly K[]
}

export class CapabilityDeniedError extends Error {
  readonly status = 403
  readonly code = "CAPABILITY_NOT_AVAILABLE"

  constructor(readonly capability: string) {
    super("La capacidad no está disponible para este cliente")
    this.name = "CapabilityDeniedError"
  }
}

/** Resolves a trusted customer grant. This does not authenticate or isolate data. */
export function resolveCapabilities<C extends ModuleCatalog>(
  catalog: C,
  grant: CustomerGrant<ModuleId<C>, CapabilityId<C>>,
) {
  if (!grant.customerId.trim()) throw new Error("El cliente es obligatorio")
  const visited = new Set<string>()
  const visiting = new Set<string>()
  function visit(id: string) {
    const definition = catalog[id]
    if (!Object.hasOwn(catalog, id)) throw new Error(`Módulo desconocido: ${id}`)
    if (visiting.has(id)) throw new Error(`Dependencia circular: ${id}`)
    if (visited.has(id)) return
    visiting.add(id)
    for (const required of definition.requires) visit(required)
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of Object.keys(catalog)) visit(id)

  const modules = new Set<string>(grant.modules)
  for (const id of modules) {
    if (!Object.hasOwn(catalog, id)) throw new Error(`Módulo desconocido: ${id}`)
    for (const required of catalog[id].requires) {
      if (!modules.has(required)) throw new Error(`${id} requiere ${required}`)
    }
  }
  const available = new Set([...modules].flatMap((id) => [...catalog[id].capabilities]))
  const capabilities = new Set<string>(grant.capabilities ?? available)
  for (const capability of capabilities) {
    if (!available.has(capability)) throw new Error(`Capacidad no concedida por los módulos: ${capability}`)
  }
  return Object.freeze({
    customerId: grant.customerId,
    modules: Object.freeze([...modules]),
    capabilities: Object.freeze([...capabilities]),
    has: (capability: CapabilityId<C>) => capabilities.has(capability),
    require(capability: CapabilityId<C>) {
      if (!capabilities.has(capability)) throw new CapabilityDeniedError(capability)
    },
  })
}
