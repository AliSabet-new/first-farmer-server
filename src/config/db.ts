import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  DATABASE_CONNECTION_LIMIT,
  DATABASE_HOST,
  DATABASE_NAME,
  DATABASE_PASSWORD,
  DATABASE_PORT,
  DATABASE_USERNAME,
} from "@/common";
import * as schema from "@/config/schema";


const pool = mysql.createPool({
  host: DATABASE_HOST,
  password: DATABASE_PASSWORD,
  user: DATABASE_USERNAME,
  port: DATABASE_PORT,
  database: DATABASE_NAME,
  connectionLimit: DATABASE_CONNECTION_LIMIT,
});

export const db = drizzle(pool, { schema, mode: "default" });
