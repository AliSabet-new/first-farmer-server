import "dotenv/config";

const API_KEY = process.env.ARVAN_VOD_API_KEY ?? "";
const BASE_URL = (process.env.ARVAN_VOD_BASE_URL || "https://napi.arvancloud.ir/vod/2.0").replace(/\/$/, "");
const auth = { Authorization: `Apikey ${API_KEY}`, Accept: "application/json" };

const channels = [
  ["GENERAL", process.env.ARVAN_VOD_GENERAL_CHANNEL_ID],
  ["ADVERTISEMENT", process.env.ARVAN_VOD_ADVERTISEMENT_CHANNEL_ID],
  ["PRODUCTS", process.env.ARVAN_VOD_PRODUCTS_CHANNEL_ID],
] as const;

const dump = async (label: string, res: Response) => {
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* raw */
  }
  console.log(`\n[${label}] ${res.status} ${res.statusText}`);
  console.log("URL:", res.url);
  console.log("Body:", typeof body === "string" ? body || "(empty)" : JSON.stringify(body, null, 2));
  return { status: res.status, body, text };
};

async function main() {
  for (const [name, channelId] of channels) {
    if (!channelId) continue;
    console.log("\n" + "#".repeat(60));
    console.log(`CHANNEL: ${name} (${channelId})`);

    await dump(
      "GET channel videos (list)",
      await fetch(`${BASE_URL}/channels/${channelId}/videos?page=1&per_page=1`, { headers: auth }),
    );

    await dump(
      "POST create video (no file — expect validation error)",
      await fetch(`${BASE_URL}/channels/${channelId}/videos`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "permission-probe",
          file_id: "nonexistent-file-id",
          convert_mode: "auto",
          parallel_convert: false,
        }),
      }),
    );
  }

  await dump("GET /videos (global)", await fetch(`${BASE_URL}/videos?page=1&per_page=1`, { headers: auth }));
}

main();
