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
  // TIMESTAMP columns are UTC. Without this, mysql2 treats returned wall-clock
  // values as the Node process local TZ (e.g. Iran +03:30) and chat/UI clocks
  // end up ~3.5h behind.
  timezone: "Z",
});

pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

export const db = drizzle(pool, { schema, mode: "default" });
