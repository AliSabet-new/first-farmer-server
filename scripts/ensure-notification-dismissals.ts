import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

async function tableExists(table: string) {
  const [rows] = await pool.query<mysql.RowDataPacket[]>("SHOW TABLES LIKE ?", [table]);
  return rows.length > 0;
}

async function run() {
  if (!(await tableExists("notification_dismissals"))) {
    await pool.query(`
      CREATE TABLE notification_dismissals (
        user_id bigint unsigned NOT NULL,
        notification_id bigint unsigned NOT NULL,
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (user_id, notification_id),
        CONSTRAINT notification_dismissals_user_id_users_id_fk
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT notification_dismissals_notification_id_notifications_id_fk
          FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
    console.log("ok: notification_dismissals");
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-notification-dismissals failed:", error);
    await pool.end();
    process.exit(1);
  });
