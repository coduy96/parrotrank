import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://parrotrank:parrotrank@localhost:5432/parrotrank",
  },
  verbose: true,
  strict: true,
});
