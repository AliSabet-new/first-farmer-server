import { serviceRequestServiceInstance } from "@modules/service-providers/service-request.service";

const INTERVAL_MS = 30 * 60 * 1000;

export function startServiceExpiryCron() {
  const run = () =>
    void serviceRequestServiceInstance
      .expireOpenRequests()
      .then((result) => {
        if (result.expired > 0) {
          console.log(`✓ Service expiry cron: expired ${result.expired} request(s)`);
        }
      })
      .catch((error) => {
        console.error("✗ Service expiry cron failed:", error);
      });

  setTimeout(run, 150_000);
  setInterval(run, INTERVAL_MS);
}
