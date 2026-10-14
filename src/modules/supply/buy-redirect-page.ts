const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const safeLogo = (value: string | null | undefined) => {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  if (raw.startsWith("/") || /^https?:\/\//i.test(raw)) return raw;
  return "";
};

export const renderBuyRedirectPage = (target: {
  url: string;
  storeName: string;
  title: string;
  logoUrl?: string | null;
}) => {
  const storeName = escapeHtml(target.storeName);
  const title = escapeHtml(target.title);
  const href = escapeHtml(target.url);
  const host = escapeHtml(hostOf(target.url));
  const initial = escapeHtml(Array.from(target.storeName.trim())[0] || "ف");
  const logo = escapeHtml(safeLogo(target.logoUrl));
  const scriptUrl = JSON.stringify(target.url).replace(/</g, "\\u003c");
  const destination = logo
    ? `<img src="${logo}" alt="" />`
    : `<span>${initial}</span>`;

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <meta http-equiv="refresh" content="3;url=${href}" />
  <title>انتقال به ${storeName}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;800&display=swap" rel="stylesheet" />
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      font-family: Vazirmatn, Tahoma, sans-serif;
      color: #14261c;
      background:
        radial-gradient(1200px 500px at 50% -180px, rgba(16, 185, 129, 0.28), transparent 70%),
        #f3f6f1;
    }
    .wrap {
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 28px 18px 36px;
    }
    .sheet {
      width: min(460px, 100%);
    }
    .brand {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin-bottom: 28px;
      color: #0f6b45;
      font-size: 13px;
      font-weight: 800;
    }
    .brand i {
      width: 10px;
      height: 10px;
      border-radius: 99px;
      background: #10b981;
      box-shadow: 0 0 0 6px rgba(16, 185, 129, 0.16);
      animation: pulse 1.6s ease-in-out infinite;
    }
    .journey {
      display: grid;
      grid-template-columns: 88px 1fr 88px;
      align-items: start;
      gap: 8px;
      margin-bottom: 28px;
    }
    .node { text-align: center; }
    .avatar {
      width: 72px;
      height: 72px;
      margin: 0 auto 8px;
      border-radius: 24px;
      display: grid;
      place-items: center;
      overflow: hidden;
      background: white;
      border: 1px solid rgba(15, 61, 40, 0.08);
      box-shadow: 0 10px 30px -18px rgba(15, 61, 40, 0.6);
      font-size: 26px;
      font-weight: 800;
      color: #0f6b45;
    }
    .avatar.to {
      background: #0f3d2e;
      color: white;
      border-color: transparent;
    }
    .avatar.from { padding: 0; background: #008c45; }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .node small {
      display: block;
      color: #5d6e64;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.6;
    }
    .track {
      position: relative;
      height: 72px;
      display: flex;
      align-items: center;
    }
    .track::before {
      content: "";
      position: absolute;
      inset-inline: 0;
      top: 50%;
      height: 2px;
      border-radius: 99px;
      background: repeating-linear-gradient(90deg, #b7d7c6 0 8px, transparent 8px 14px);
    }
    .dot {
      position: absolute;
      top: 50%;
      width: 14px;
      height: 14px;
      margin-top: -7px;
      border-radius: 99px;
      background: #059669;
      box-shadow: 0 0 0 6px rgba(5, 150, 105, 0.16);
      inset-inline-start: 0;
      animation: travel 2.2s ease-in-out infinite;
    }
    @keyframes travel {
      0% { inset-inline-start: 0; }
      70% { inset-inline-start: calc(100% - 14px); }
      100% { inset-inline-start: calc(100% - 14px); }
    }
    @keyframes pulse {
      50% { box-shadow: 0 0 0 10px rgba(16, 185, 129, 0); }
    }
    h1 {
      margin: 0;
      text-align: center;
      font-size: 15px;
      font-weight: 600;
      color: #5d6e64;
    }
    .store {
      margin: 8px 0 0;
      text-align: center;
      font-size: 28px;
      line-height: 1.45;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .meta {
      margin-top: 18px;
      padding: 14px 16px;
      border-radius: 20px;
      background: white;
      border: 1px solid rgba(15, 61, 40, 0.08);
    }
    .product {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.7;
    }
    .host {
      margin: 6px 0 0;
      direction: ltr;
      text-align: right;
      color: #6b7c74;
      font-size: 12px;
    }
    .wait {
      margin-top: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      color: #3e5248;
      font-size: 13px;
      font-weight: 600;
    }
    .ring {
      width: 28px;
      height: 28px;
      transform: rotate(-90deg);
    }
    .ring circle { fill: none; stroke-width: 3; }
    .ring .base { stroke: #d7efe4; }
    .ring .value {
      stroke: #059669;
      stroke-linecap: round;
      stroke-dasharray: 82;
      stroke-dashoffset: 82;
      animation: draw 2.4s linear forwards;
    }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    a.go {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 56px;
      margin-top: 18px;
      border-radius: 18px;
      background: #0f3d2e;
      color: white;
      text-decoration: none;
      font-weight: 800;
      font-size: 16px;
      box-shadow: 0 16px 30px -18px rgba(15, 61, 40, 0.9);
    }
    a.go:hover { background: #14573f; }
    .fallback {
      margin: 16px 0 0;
      text-align: center;
      color: #6b7c74;
      font-size: 13px;
      line-height: 1.9;
    }
    .fallback a { color: #0f6b45; font-weight: 800; }
  </style>
</head>
<body>
  <div class="wrap">
    <main class="sheet">
      <div class="brand"><i></i> اول‌کشاورز</div>
      <div class="journey">
        <div class="node">
          <div class="avatar from"><img src="/192.png" alt="اول‌کشاورز" /></div>
          <small>اول‌کشاورز</small>
        </div>
        <div class="track" aria-hidden="true"><span class="dot"></span></div>
        <div class="node">
          <div class="avatar to">${destination}</div>
          <small>فروشگاه</small>
        </div>
      </div>
      <h1>در حال انتقال به فروشگاه</h1>
      <p class="store">${storeName}</p>
      ${
        title || host
          ? `<div class="meta">
              ${title ? `<p class="product">${title}</p>` : ""}
              ${host ? `<p class="host">${host}</p>` : ""}
            </div>`
          : ""
      }
      <div class="wait">
        <svg class="ring" viewBox="0 0 32 32" aria-hidden="true">
          <circle class="base" cx="16" cy="16" r="13"></circle>
          <circle class="value" cx="16" cy="16" r="13"></circle>
        </svg>
        <span>چند لحظه دیگر وارد فروشگاه می‌شوید</span>
      </div>
      <a class="go" href="${href}" rel="noopener noreferrer">ورود به ${storeName}</a>
      <p class="fallback">
        خرید در سایت خود فروشنده انجام می‌شود.
        <br />
        اگر منتقل نشدید، <a href="${href}" rel="noopener noreferrer">اینجا بزنید</a>.
      </p>
    </main>
  </div>
  <script>
    setTimeout(function () { location.replace(${scriptUrl}); }, 2400);
  </script>
</body>
</html>`;
};
