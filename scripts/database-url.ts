/** Resolve MySQL URL from DATABASE_URL or DATABASE_* parts (strips Prisma-style ?schema=). */
export function resolveDatabaseUrl(): string {
  const fromEnv = (process.env.DATABASE_URL || "").replace(/\?schema=.*$/, "").trim();
  if (fromEnv) return fromEnv;

  const host = process.env.DATABASE_HOST || "localhost";
  const port = process.env.DATABASE_PORT || "3306";
  const user = process.env.DATABASE_USERNAME || "";
  const password = process.env.DATABASE_PASSWORD || "";
  const name = process.env.DATABASE_NAME || "";

  if (!user || !name) {
    throw new Error(
      "DATABASE_URL is empty and DATABASE_USERNAME/DATABASE_NAME are missing. Set DATABASE_URL (or host credentials) in .env",
    );
  }

  const auth = password ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}` : encodeURIComponent(user);
  return `mysql://${auth}@${host}:${port}/${name}`;
}
