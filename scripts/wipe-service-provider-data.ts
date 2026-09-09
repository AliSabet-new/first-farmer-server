/**
 * Wipe service-provider domain data (standalone service_profiles stack).
 * Does not touch goods business profiles (PRODUCT / INPUTS / EQUIPMENT).
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

async function count(conn: mysql.Connection, sql: string, params: unknown[] = []) {
  const [rows] = await conn.query(sql, params);
  const row = (rows as Array<{ c: number }>)[0];
  return Number(row?.c ?? 0);
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  await conn.beginTransaction();

  try {
    const before = {
      jobEvents: await count(conn, "SELECT COUNT(1) AS c FROM service_job_events"),
      quotes: await count(conn, "SELECT COUNT(1) AS c FROM service_quotes"),
      requests: await count(conn, "SELECT COUNT(1) AS c FROM service_requests"),
      presence: await count(conn, "SELECT COUNT(1) AS c FROM service_presence"),
      offerings: await count(conn, "SELECT COUNT(1) AS c FROM service_offerings"),
      slots: await count(conn, "SELECT COUNT(1) AS c FROM service_availability_slots"),
      outages: await count(conn, "SELECT COUNT(1) AS c FROM service_equipment_outages"),
      profiles: await count(conn, "SELECT COUNT(1) AS c FROM service_profiles"),
      apps: await count(conn, "SELECT COUNT(1) AS c FROM service_applications"),
    };
    console.log("Before:", before);

    await conn.query("UPDATE service_requests SET booked_slot_id = NULL, accepted_quote_id = NULL");
    await conn.query("UPDATE service_quotes SET availability_slot_id = NULL");
    await conn.query(
      "UPDATE service_availability_slots SET held_by_quote_id = NULL, booked_by_request_id = NULL, outage_id = NULL",
    );
    await conn.query("UPDATE service_applications SET service_profile_id = NULL");

    await conn.query("DELETE FROM service_job_events");
    await conn.query("DELETE FROM service_quote_media");
    await conn.query("DELETE FROM service_quotes");
    await conn.query("DELETE FROM service_request_media");
    await conn.query("DELETE FROM service_requests");
    await conn.query("DELETE FROM service_presence");
    await conn.query("DELETE FROM service_offering_media");
    await conn.query("DELETE FROM service_offerings");
    await conn.query("DELETE FROM service_availability_slots");
    await conn.query("DELETE FROM service_equipment_outages");
    await conn.query("DELETE FROM service_applications");
    await conn.query("DELETE FROM service_profiles");

    try {
      await conn.query(
        `DELETE cm FROM conversation_messages cm
         INNER JOIN conversations c ON c.id = cm.conversation_id
         WHERE c.context_type = 'SERVICE_REQUEST'`,
      );
      await conn.query(
        `DELETE m FROM conversation_members m
         INNER JOIN conversations c ON c.id = m.conversation_id
         WHERE c.context_type = 'SERVICE_REQUEST'`,
      );
      await conn.query("DELETE FROM conversations WHERE context_type = 'SERVICE_REQUEST'");
    } catch (e) {
      console.warn("conversation cleanup skipped:", (e as Error).message);
    }

    try {
      await conn.query(
        "DELETE FROM notifications WHERE type IN ('SERVICE_QUOTE', 'SERVICE_JOB', 'SERVICE_REQUEST', 'SERVICE_APPLICATION')",
      );
    } catch (e) {
      console.warn("notification cleanup skipped:", (e as Error).message);
    }

    try {
      const [roleResult] = await conn.query(`
        UPDATE users u
        SET role = 'CUSTOMER'
        WHERE u.role = 'SERVICE_PROVIDER'
          AND NOT EXISTS (
            SELECT 1 FROM service_profiles sp
            WHERE sp.owner_user_id = u.id AND sp.deleted_at IS NULL
          )
      `);
      console.log("roles reset:", (roleResult as { affectedRows?: number }).affectedRows ?? 0);
    } catch (e) {
      console.warn("role reset skipped:", (e as Error).message);
    }

    const after = {
      requests: await count(conn, "SELECT COUNT(1) AS c FROM service_requests"),
      offerings: await count(conn, "SELECT COUNT(1) AS c FROM service_offerings"),
      slots: await count(conn, "SELECT COUNT(1) AS c FROM service_availability_slots"),
      outages: await count(conn, "SELECT COUNT(1) AS c FROM service_equipment_outages"),
      profiles: await count(conn, "SELECT COUNT(1) AS c FROM service_profiles"),
      apps: await count(conn, "SELECT COUNT(1) AS c FROM service_applications"),
    };

    await conn.commit();
    console.log("After:", after);
    console.log("Service provider data wiped.");
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
