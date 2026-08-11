/**
 * One-off probe: TUS upload + create video, logs full Arvan HTTP responses.
 * Usage: bun run scripts/probe-arvan-vod.ts
 */
import "dotenv/config";

const API_KEY = process.env.ARVAN_VOD_API_KEY ?? "";
const CHANNEL_ID =
  process.env.ARVAN_VOD_GENERAL_CHANNEL_ID ||
  process.env.ARVAN_VOD_CHANNEL_ID ||
  "";
const BASE_URL = (process.env.ARVAN_VOD_BASE_URL || "https://napi.arvancloud.ir/vod/2.0").replace(
  /\/$/,
  "",
);

const auth = { Authorization: `Apikey ${API_KEY}` };
const TUS = "1.0.0";

const logSection = (title: string) => {
  console.log("\n" + "=".repeat(72));
  console.log(title);
  console.log("=".repeat(72));
};

const dumpResponse = async (label: string, res: Response) => {
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text
  }
  console.log(`\n--- ${label} ---`);
  console.log("URL:", res.url);
  console.log("Status:", res.status, res.statusText);
  console.log("Headers:", Object.fromEntries(res.headers.entries()));
  console.log("Body:", typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2));
  return { status: res.status, body: parsed, text };
};

async function main() {
  if (!API_KEY || !CHANNEL_ID) {
    console.error("Missing ARVAN_VOD_API_KEY or channel id in .env");
    process.exit(1);
  }

  // Minimal bytes — enough for TUS session; Arvan may reject on transcode but we want createVideo error.
  const filename = "probe-test.mp4";
  const filetype = "video/mp4";
  const bytes = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
  ]);
  const size = bytes.length;
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  const metadata = `filename ${b64(filename)},filetype ${b64(filetype)}`;

  logSection("1) POST TUS session — create upload");
  const sessionRes = await fetch(`${BASE_URL}/channels/${CHANNEL_ID}/files`, {
    method: "POST",
    headers: {
      ...auth,
      "Tus-Resumable": TUS,
      "Upload-Length": String(size),
      "Upload-Metadata": metadata,
    },
  });
  await dumpResponse("TUS create session", sessionRes);

  if (sessionRes.status !== 201) {
    process.exit(1);
  }

  const location = sessionRes.headers.get("location") || sessionRes.headers.get("Location");
  if (!location) {
    console.error("No Location header on TUS session");
    process.exit(1);
  }

  const uploadUrl = /^https?:\/\//i.test(location)
    ? location
    : `${new URL(BASE_URL).origin}${location.startsWith("/") ? "" : "/"}${location}`;
  const fileId = uploadUrl.split("?")[0].replace(/\/$/, "").split("/").pop() ?? "";
  console.log("\nfileId:", fileId);
  console.log("uploadUrl:", uploadUrl);

  logSection("2) PATCH TUS — upload bytes");
  const patchRes = await fetch(uploadUrl, {
    method: "PATCH",
    headers: {
      ...auth,
      "Tus-Resumable": TUS,
      "Upload-Offset": "0",
      "Content-Type": "application/offset+octet-stream",
    },
    body: bytes,
  });
  await dumpResponse("TUS patch upload", patchRes);

  logSection("3) POST create video — convert_mode: auto");
  const autoPayload = {
    title: "probe-test",
    file_id: fileId,
    convert_mode: "auto",
    parallel_convert: false,
  };
  const autoRes = await fetch(`${BASE_URL}/channels/${CHANNEL_ID}/videos`, {
    method: "POST",
    headers: {
      ...auth,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(autoPayload),
  });
  await dumpResponse("create video (auto)", autoRes);

  logSection("4) POST create video — convert_mode: manual");
  const manualPayload = {
    title: "probe-test",
    file_id: fileId,
    convert_mode: "manual",
    convert_info: [
      {
        audio_bitrate: 128,
        video_bitrate: 1000,
        resolution: "720p",
      },
    ],
    parallel_convert: false,
  };
  const manualRes = await fetch(`${BASE_URL}/channels/${CHANNEL_ID}/videos`, {
    method: "POST",
    headers: {
      ...auth,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(manualPayload),
  });
  await dumpResponse("create video (manual)", manualRes);

  logSection("Done");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
