ALTER TABLE `search_events`
  MODIFY `resource` enum('listings','classified','owner_product','feed','articles','market_prices','suppliers','inputs') NOT NULL,
  ALGORITHM=INSTANT;
--> statement-breakpoint
