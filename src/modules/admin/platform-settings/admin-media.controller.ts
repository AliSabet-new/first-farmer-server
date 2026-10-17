import { AppError, ApiResponse, catchAsync } from "@/core";
import { fileHelpers, FileHelpers } from "@/common";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

const toHostedImageUrl = (storedPath: string) => {
  const webPath = toPublicStoragePath(storedPath);
  if (!webPath) throw new AppError("آپلود تصویر انجام نشد.", 500);
  return webPath;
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
