import { defineConfig } from "drizzle-kit";

import { resolveDatabaseUrl } from "./scripts/database-url";

export default defineConfig({
  dialect: "mysql",
  out: "./src/config",
  schema: "./src/config/schema/index.ts",
  strict: true,
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
});
