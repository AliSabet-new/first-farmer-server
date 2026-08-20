import { supplyRequestServiceInstance } from "@modules/supply/supply-request.service";

const INTERVAL_MS = 30 * 60 * 1000;

export function startSupplyExpiryCron() {
  const run = () =>
    void supplyRequestServiceInstance
      .expireOpenRequests()
      .then((result) => {
        if (result.expired > 0) {
          console.log(`✓ Supply expiry cron: expired ${result.expired} request(s)`);
        }
      })
      .catch((error) => {
        console.error("✗ Supply expiry cron failed:", error);
      });

  setTimeout(run, 120_000);
  setInterval(run, INTERVAL_MS);
}
