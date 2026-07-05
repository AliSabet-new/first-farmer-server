import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

try {
  await pool.query(
    "ALTER TABLE `users` ADD `response_status` enum('AVAILABLE','BUSY') NOT NULL DEFAULT 'AVAILABLE'",
  );
  console.log("Added response_status column.");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes("Duplicate column")) throw error;
  console.log("response_status column already exists.");
}

try {
  await pool.query(
    "ALTER TABLE `users` ADD `sms_notifications_enabled` boolean NOT NULL DEFAULT true",
  );
  console.log("Added sms_notifications_enabled column.");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes("Duplicate column")) throw error;
  console.log("sms_notifications_enabled column already exists.");
} finally {
  await pool.end();
}
