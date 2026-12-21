import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

const root = process.cwd()
const portableRoot = path.join(root, "src/modules/coupons")
function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__") return []
    const name = path.join(directory, entry.name)
    return entry.isDirectory() ? files(name) : /\.tsx?$/.test(name) ? [name] : []
  })
}
function imports(file: string) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
  const result: string[] = []
  function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      result.push(node.moduleSpecifier.text)
    }
    if (ts.isCallExpression(node) && (
      node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require")
    ) && ts.isStringLiteral(node.arguments[0])) result.push(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return result
}

describe("modular architecture boundaries", () => {
  it("keeps all coupon runtime imports inside the portable module", () => {
    for (const file of files(portableRoot)) {
      for (const specifier of imports(file)) {
        expect(specifier.startsWith("."), `${file}: ${specifier}`).toBe(true)
        const target = path.resolve(path.dirname(file), specifier)
        expect(target.startsWith(portableRoot + path.sep), `${file}: ${specifier}`).toBe(true)
      }
      expect(readFileSync(file, "utf8")).not.toMatch(/\bprocess\.env\b/)
    }
  })
  it("allows application consumers to import only the coupon public entry", () => {
    for (const file of files(path.join(root, "src"))) {
      if (file.startsWith(portableRoot + path.sep)) continue
      for (const specifier of imports(file)) {
        if (specifier.includes("modules/coupons")) expect(specifier).toBe("@/modules/coupons")
      }
    }
  })
  it("keeps the independent consumer free from host imports", () => {
    for (const file of files(path.join(root, "fixtures/coupons-consumer"))) {
      for (const specifier of imports(file)) {
        expect(specifier === "../../src/modules/coupons" || specifier.startsWith("./")).toBe(true)
      }
    }
  })
})
