import { defineConfig } from "drizzle-kit";

import { DATABASE_URL } from "@/common";

export default defineConfig({
  dialect: "mysql",
  out: "./src/config",
  schema: "./src/config/schema/index.ts",
  verbose: true,
  strict: true,
  dbCredentials: {
    url: DATABASE_URL,
  },
});
