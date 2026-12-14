import { defineConfig } from "vitest/config";
import path from "node:path";

// The role matrix checked against the REAL local database (RLS policies),
// signing in as each seeded dev user. Needs the local Supabase running:
//   pnpm test:rls
export default defineConfig({
  test: {
    include: ["tests/rls/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
