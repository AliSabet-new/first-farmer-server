import { AppError, ApiResponse, catchAsync } from "@/core";
import { fileHelpers, FileHelpers } from "@/common";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

const isPrivateHost = (hostname: string) =>
  hostname === "localhost" ||
  hostname === "127.0.0.1" ||
  hostname.startsWith("10.") ||
  hostname.startsWith("192.168.") ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

const toHostedImageUrl = (storedPath: string) => {
  const webPath = toPublicStoragePath(storedPath);
  if (!webPath) throw new AppError("آپلود تصویر انجام نشد.", 500);

  const raw = (process.env.CLIENT_URL || "http://localhost:3000").trim().replace(/\/$/, "");
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  const absolute = new URL(webPath, `${withProtocol}/`);
  if (!isPrivateHost(absolute.hostname)) absolute.protocol = "https:";
  return absolute.toString();
};

export class AdminMediaController {
  constructor(private readonly files: FileHelpers) {}

  upload = catchAsync(async (req, res) => {
    const storedPath = this.files.getFileByField(req, "image")?.path;
    if (!storedPath) throw new AppError("تصویر الزامی است.", 400);

    res.status(201).json(ApiResponse.success(toHostedImageUrl(storedPath)));
  });
}

export const adminMediaController = new AdminMediaController(fileHelpers);

export const adminMediaImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/media",
    allowedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".gif"],
    maxFileSize: 8 * 1024 * 1024,
  },
  { format: "webp", quality: 85, resize: { width: 1920, height: 1920, fit: "inside" } },
);
