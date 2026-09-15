/**
 * Clear service jobs timetable (availability slots + outages) and all service requests/quotes.
 * Keeps service profiles, offerings, applications, and trust data.
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

async function count(conn: mysql.Connection, sql: string) {
  const [rows] = await conn.query(sql);
  const row = (rows as Array<{ c: number }>)[0];
  return Number(row?.c ?? 0);
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  await conn.beginTransaction();

  try {
    const before = {
      jobEvents: await count(conn, "SELECT COUNT(1) AS c FROM service_job_events"),
      quoteMedia: await count(conn, "SELECT COUNT(1) AS c FROM service_quote_media"),
      quotes: await count(conn, "SELECT COUNT(1) AS c FROM service_quotes"),
      requestMedia: await count(conn, "SELECT COUNT(1) AS c FROM service_request_media"),
      requests: await count(conn, "SELECT COUNT(1) AS c FROM service_requests"),
      slots: await count(conn, "SELECT COUNT(1) AS c FROM service_availability_slots"),
      outages: await count(conn, "SELECT COUNT(1) AS c FROM service_equipment_outages"),
    };
    console.log("Before:", before);

    await conn.query(
      "UPDATE service_requests SET booked_slot_id = NULL, accepted_quote_id = NULL",
    );
    await conn.query("UPDATE service_quotes SET availability_slot_id = NULL");
    await conn.query(
      "UPDATE service_availability_slots SET held_by_quote_id = NULL, booked_by_request_id = NULL, outage_id = NULL",
    );
    await conn.query(
      "UPDATE service_presence SET active_request_id = NULL WHERE active_request_id IS NOT NULL",
    );

    await conn.query("DELETE FROM service_job_events");
    await conn.query("DELETE FROM service_quote_media");
    await conn.query("DELETE FROM service_quotes");
    await conn.query("DELETE FROM service_request_media");
    await conn.query("DELETE FROM service_requests");
    await conn.query("DELETE FROM service_availability_slots");
    await conn.query("DELETE FROM service_equipment_outages");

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
        "DELETE FROM notifications WHERE type IN ('SERVICE_QUOTE', 'SERVICE_JOB', 'SERVICE_REQUEST')",
      );
    } catch (e) {
      console.warn("notification cleanup skipped:", (e as Error).message);
    }

    const after = {
      jobEvents: await count(conn, "SELECT COUNT(1) AS c FROM service_job_events"),
      quotes: await count(conn, "SELECT COUNT(1) AS c FROM service_quotes"),
      requests: await count(conn, "SELECT COUNT(1) AS c FROM service_requests"),
      slots: await count(conn, "SELECT COUNT(1) AS c FROM service_availability_slots"),
      outages: await count(conn, "SELECT COUNT(1) AS c FROM service_equipment_outages"),
    };

    await conn.commit();
    console.log("After:", after);
    console.log("Cleared: calendar slots, outages, service requests, quotes, job events.");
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
