import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/modules/coupons/**/*.ts"],
    ignores: ["src/modules/coupons/__tests__/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: ["@/**", "next", "next/**", "react", "react/**", "@prisma/**", "node:*", "**/generated/**"],
      }],
    },
  },
  {
    files: ["src/application/**/*.{ts,tsx}", "src/lib/coupon*.ts", "src/app/api/cupones/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/modules/*/*"] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "public/pdf.worker.min.mjs",
    "public/tesseract/**",
  ]),
  {
    files: ["**/__tests__/**", "**/*.test.*"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-function-type": "off",
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
