import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

async function columnExists(table: string, column: string) {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
  return rows.length > 0;
}

async function indexExists(table: string, indexName: string) {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, [indexName]);
  return rows.length > 0;
}

async function tableExists(table: string) {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(`SHOW TABLES LIKE ?`, [table]);
  return rows.length > 0;
}

async function run() {
  if (!(await columnExists("articles", "kind"))) {
    await pool.query(
      `ALTER TABLE articles ADD COLUMN kind enum('NEWS','ARTICLE') NOT NULL DEFAULT 'ARTICLE' AFTER category_id`,
    );
    console.log("ok: articles.kind");
  }

  if (!(await indexExists("articles", "ix_articles_kind_feed"))) {
    await pool.query(`CREATE INDEX ix_articles_kind_feed ON articles (kind, published_at)`);
    console.log("ok: ix_articles_kind_feed");
  }

  if (!(await columnExists("tags", "scope"))) {
    await pool.query(`ALTER TABLE tags ADD COLUMN scope enum('CONTENT') NOT NULL DEFAULT 'CONTENT' AFTER slug`);
    console.log("ok: tags.scope");
  }

  if (await indexExists("tags", "uk_tags_slug")) {
    await pool.query(`ALTER TABLE tags DROP INDEX uk_tags_slug`);
    console.log("ok: dropped uk_tags_slug");
  }

  if (!(await indexExists("tags", "uk_tags_slug_scope"))) {
    await pool.query(`CREATE UNIQUE INDEX uk_tags_slug_scope ON tags (slug, scope)`);
    console.log("ok: uk_tags_slug_scope");
  }

  if (!(await indexExists("tags", "ix_tags_scope_name"))) {
    await pool.query(`CREATE INDEX ix_tags_scope_name ON tags (scope, name)`);
    console.log("ok: ix_tags_scope_name");
  }

  if (!(await indexExists("article_tags", "ix_article_tags_tag_id"))) {
    await pool.query(`CREATE INDEX ix_article_tags_tag_id ON article_tags (tag_id)`);
    console.log("ok: ix_article_tags_tag_id");
  }

  if (!(await columnExists("videos", "description"))) {
    await pool.query(`ALTER TABLE videos ADD COLUMN description text NULL AFTER title`);
    console.log("ok: videos.description");
  }

  if (!(await columnExists("videos", "published_at"))) {
    await pool.query(`ALTER TABLE videos ADD COLUMN published_at timestamp(3) NULL AFTER size_bytes`);
    console.log("ok: videos.published_at");
  }

  if (!(await columnExists("videos", "view_count"))) {
    await pool.query(`ALTER TABLE videos ADD COLUMN view_count int unsigned NOT NULL DEFAULT 0 AFTER published_at`);
    console.log("ok: videos.view_count");
  }

  if (!(await indexExists("videos", "ix_videos_public_feed"))) {
    await pool.query(`CREATE INDEX ix_videos_public_feed ON videos (status, published_at, deleted_at)`);
    console.log("ok: ix_videos_public_feed");
  }

  if (!(await tableExists("video_tags"))) {
    await pool.query(`
      CREATE TABLE video_tags (
        video_id bigint unsigned NOT NULL,
        tag_id bigint unsigned NOT NULL,
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (video_id, tag_id),
        CONSTRAINT video_tags_video_id_videos_id_fk FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT video_tags_tag_id_tags_id_fk FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE ON UPDATE CASCADE,
        INDEX ix_video_tags_tag_id (tag_id)
      )
    `);
    console.log("ok: video_tags table");
  }

  await pool.query(
    `UPDATE videos SET published_at = created_at WHERE status = 'ready' AND entity_type = 'NONE' AND published_at IS NULL`,
  );
  console.log("ok: backfilled videos.published_at");
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-content-tags failed:", error);
    await pool.end();
    process.exit(1);
  });
