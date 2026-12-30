import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const now = new Date();

const phoneFor = (index: number) => `0912000${String(index).padStart(4, "0")}`;

const seedUsers = Array.from({ length: 50 }, (_, index) => ({
  phone: phoneFor(index),
  firstName: `کاربر`,
  lastName: `سید ${index + 1}`,
  role: "CUSTOMER",
  status: index % 11 === 0 ? "INACTIVE" : "ACTIVE",
  isVerified: true,
}));

const seedAdmin = {
  phone: phoneFor(50),
  firstName: "ادمین",
  lastName: "سید",
  role: "SUPER_ADMIN",
  status: "ACTIVE",
  isVerified: true,
};

try {
  const [existingSeedUsers] = (await pool.query(
    "SELECT id FROM users WHERE phone LIKE '0912000%'",
  )) as [Array<{ id: number }>, mysql.FieldPacket[]];
  const seedUserIds = existingSeedUsers.map((row) => row.id);

  if (seedUserIds.length > 0) {
    await pool.query("DELETE FROM owner_product_registrations WHERE user_id IN (?)", [seedUserIds]);
    await pool.query("DELETE FROM users WHERE id IN (?)", [seedUserIds]);
  }

  const [userResult] = await pool.query(
    `INSERT INTO users (first_name, last_name, phone, role, status, is_verified)
     VALUES ?`,
    [[...seedUsers, seedAdmin].map((user) => [
      user.firstName,
      user.lastName,
      user.phone,
      user.role,
      user.status,
      user.isVerified,
    ])],
  );
  const adminId = Number((userResult as mysql.ResultSetHeader).insertId) + 50;

  const [insertedUsers] = (await pool.query(
    "SELECT id, phone FROM users WHERE phone LIKE '0912000%' ORDER BY phone",
  )) as [Array<{ id: number; phone: string }>, mysql.FieldPacket[]];

  const products: Array<Array<unknown>> = [];
  const ads: Array<Array<unknown>> = [];
  const titles = ["گندم", "جو", "برنج", "سیب زمینی", "پیاز", "گوجه فرنگی", "خیار", "زردآلو"];
  const adTitles = ["خرید تراکتور", "فروش کود", "اجاره کمباین", "خرید تجهیزات مزرعه", "فروش بذر"];

  for (const [userIndex, user] of insertedUsers
    .filter((row) => row.phone !== seedAdmin.phone)
    .entries()) {
    const count = userIndex < 10 ? 6 : userIndex < 20 ? 5 : 1 + (userIndex % 4);
    for (let productIndex = 0; productIndex < count; productIndex += 1) {
      const isExpired = (userIndex + productIndex) % 3 === 0;
      const publishedAt = new Date(now.getTime() - (productIndex + 1) * 86400_000);
      const expiresAt = isExpired
        ? new Date(now.getTime() - 86400_000)
        : new Date(now.getTime() + (30 + productIndex) * 86400_000);
      const approvalStatus =
        (userIndex + productIndex) % 7 === 0
          ? "PENDING"
          : (userIndex + productIndex) % 9 === 0
            ? "REJECTED"
            : "APPROVED";

      products.push([
        user.id,
        `${titles[(userIndex + productIndex) % titles.length]} سید ${userIndex + 1}-${productIndex + 1}`,
        `SEED-${userIndex + 1}-${productIndex + 1}`,
        "0",
        "KG",
        publishedAt,
        expiresAt,
        "ACTIVE",
        approvalStatus,
        (userIndex + productIndex) % 4 === 0 ? "BEFORE_HARVEST" : "HARVESTING",
        now,
        now,
      ]);
    }

    const adCount = userIndex < 10 ? 6 : userIndex < 20 ? 5 : 1 + (userIndex % 4);
    for (let adIndex = 0; adIndex < adCount; adIndex += 1) {
      const isExpired = (userIndex + adIndex) % 3 === 0;
      const isRejected = (userIndex + adIndex) % 11 === 0;
      const isPending = (userIndex + adIndex) % 7 === 0;
      const publishedAt = new Date(now.getTime() - (adIndex + 2) * 86400_000);
      const expiresAt = isExpired
        ? new Date(now.getTime() - 86400_000)
        : new Date(now.getTime() + (25 + adIndex) * 86400_000);

      ads.push([
        user.id,
        adTitles[(userIndex + adIndex) % adTitles.length],
        `AD-SEED-${userIndex + 1}-${adIndex + 1}`,
        publishedAt,
        expiresAt,
        "ACTIVE",
        isRejected ? "REJECTED" : isPending ? "PENDING" : "APPROVED",
        now,
        now,
      ]);
    }
  }

  await pool.query(
    `INSERT INTO owner_product_registrations
       (user_id, title, order_code, price, weight_unit, published_at, expires_at, status,
        approval_status, process_status, created_at, updated_at)
     VALUES ?`,
    [products],
  );

  await pool.query(
    `INSERT INTO classified_listings
       (user_id, title, order_code, published_at, expires_at, status, approval_status, created_at, updated_at)
     VALUES ?`,
    [ads],
  );

  console.log(
    `Seeded ${seedUsers.length} users, 1 SUPER_ADMIN, ${products.length} products, and ${ads.length} ads.`,
  );
  console.log(`Admin phone: ${seedAdmin.phone}`);
  console.log(`Admin database id: ${adminId}`);
} finally {
  await pool.end();
}
