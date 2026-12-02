import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

const sharedTestConfig = {
  globals: true,
  setupFiles: [path.resolve(rootDir, "vitest.setup.ts")],
};

export default defineConfig({
  plugins: [react()],
  test: {
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "./coverage",
      include: ["apps/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
      exclude: [
        "**/node_modules/**",
        "**/.next/**",
        "**/dist/**",
        "**/generated/**",
        "**/test-utils/**",
        "packages/ui/src/components/ui/**",
        "packages/api-client/src/types.ts",
        "**/layout.tsx",
        "**/not-found.tsx",
        "**/*.d.ts",
        "**/*.config.*",
        "**/*.{test,spec}.{ts,tsx}",
      ],
    },
    projects: [
      {
        plugins: [react()],
        test: {
          ...sharedTestConfig,
          name: "api-client",
          environment: "node",
          include: ["packages/api-client/src/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        plugins: [react()],
        test: {
          ...sharedTestConfig,
          name: "ui",
          environment: "jsdom",
          include: ["packages/ui/src/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        plugins: [react()],
        resolve: {
          alias: {
            "@": path.resolve(rootDir, "apps/client"),
          },
        },
        test: {
          ...sharedTestConfig,
          name: "client",
          environment: "jsdom",
          include: ["apps/client/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        plugins: [react()],
        resolve: {
          alias: {
            "@": path.resolve(rootDir, "apps/platform"),
          },
        },
        test: {
          ...sharedTestConfig,
          name: "platform",
          environment: "jsdom",
          include: ["apps/platform/**/*.{test,spec}.{ts,tsx}"],
        },
      },
    ],
  },
});
