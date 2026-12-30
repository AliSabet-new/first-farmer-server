// server.ts (or your endpoint file)
import { sql } from "drizzle-orm"; // For connection test
import { createServer } from "http";

// local modules
import { app } from "@/app";
import { db } from "@/config/db";
import { webSocketGatewayInstance } from "@/gateway";
import { PORT } from "@/common";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { conversationServiceInstance } from "@modules/conversation";
import { startOwnerProductProcessStatusCron } from "@modules/owner-product/owner-product-process-status.cron";
import { startSupplyExpiryCron } from "@modules/supply/supply-expiry.cron";
import { startServiceExpiryCron } from "@modules/service-providers/service-expiry.cron";
import { registerPersianSearchCorrection } from "@modules/search/query-correction";

// Create HTTP server
const httpServer = createServer(app);
 

// Initialize WebSocket gateway
webSocketGatewayInstance.initialize(httpServer);

// Register socket handlers for user modules
notificationServiceInstance.registerSocketHandlers();
conversationServiceInstance.registerSocketHandlers();

// Application Entry – Test DB connection, then start server
async function bootstrap() {
  try {
    // Test Drizzle + MySQL connection
    await db.execute(sql`SELECT 1 as ping`);
    console.log("✓ MySQL + Drizzle connected");
  } catch (error) {
    console.error("✗ Database connection failed:", error);
    process.exit(1);
  }

  registerPersianSearchCorrection();
  void import("@modules/search/query-correction/search-vocabulary.service")
    .then(({ searchVocabularyServiceInstance }) =>
      searchVocabularyServiceInstance.refresh(),
    )
    .catch((error) => {
      console.error("✗ Search vocabulary warm-up failed:", error);
    });

  // Start HTTP server
  httpServer.listen(PORT, () => {
    console.log(`✓ Server running on ${PORT}`);
    console.log(`📱 WebSocket ready`);

    // Aval-style harvest status advance (READY_TO_HARVEST / harvest date → HARVESTING).
    startOwnerProductProcessStatusCron();
    startSupplyExpiryCron();
    startServiceExpiryCron();
  });
}

bootstrap().catch((err) => {
  console.error("✗ Failed to start server:", err);
  process.exit(1);
});

// Graceful shutdown handler
async function gracefulShutdown(signal: string) {
  console.log(`\n${signal} received. Starting graceful shutdown...`);

  // Stop accepting new connections
  httpServer.close(async () => {
    console.log("✓ HTTP server closed");

    try {
      // Shutdown WebSocket
      await webSocketGatewayInstance.shutdown();
      console.log("✓ WebSocket shutdown complete");

      // Drizzle pool auto-closes on process exit - no explicit disconnect needed
      console.log("✓ Drizzle MySQL pool cleaned up");

      process.exit(0);
    } catch (error) {
      console.error("✗ Error during shutdown:", error);
      process.exit(1);
    }
  });

  // Force shutdown timeout
  setTimeout(() => {
    console.error("✗ Forced shutdown after 10s timeout");
    process.exit(1);
  }, 10000);
}

// Signal handlers
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("uncaughtException", (error) => {
  console.error("✗ Uncaught Exception:", error);
});
process.on("unhandledRejection", (reason, promise) => {
  console.error("✗ Unhandled Rejection at:", promise, "reason:", reason);
});
