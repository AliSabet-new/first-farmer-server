import { serialize } from "superjson";

export class AppError extends Error {
  public statusCode: number;
  public details?: any;
  public status: string;

  // Modified constructor: Accepts either a string message or an unknown error (for auto-formatting)
  constructor(errorOrMessage: string | unknown, statusCode: number = 500, details?: any) {
    // Handle string messages (backward compatibility)
    let message: string;
    let finalStatusCode = statusCode;
    let finalDetails = details;

    if (typeof errorOrMessage === "string") {
      message = errorOrMessage;
    } else {
      // Auto-format Drizzle errors (embedded logic from formatDrizzleError)
      const appError = AppError.formatDrizzleError(errorOrMessage);
      message = appError.message;
      finalStatusCode = appError.statusCode;
      finalDetails = appError.details;
    }

    // Call super() FIRST before accessing 'this' (fixes TypeScript error)
    super(message);
    this.statusCode = finalStatusCode;
    this.status = `${this.statusCode}`.startsWith("4") ? "fail" : "error";
    this.details = finalDetails;
    Error.captureStackTrace(this, this.constructor);
  }

  // Embedded static method for formatting (extracted from formatDrizzleError for reuse)
  private static formatDrizzleError(error: unknown): AppError {
    const mysqlError = AppError.unwrapMysqlError(error);

    // Unique constraint violation
    if (isDrizzleUniqueError(error) || mysqlError?.errno === 1062 || mysqlError?.code === "ER_DUP_ENTRY") {
      const constraint = mysqlError?.sqlMessage ?? (error as DrizzleError).constraint ?? (error as DrizzleError).detail ?? "نامشخص";
      return new AppError(`مقداری که وارد کرده‌اید تکراری است. لطفاً مقدار متفاوتی وارد کنید.`, 400);
    }

    // Foreign key violation
    if (isDrizzleForeignKeyError(error) || mysqlError?.errno === 1452 || mysqlError?.code === "ER_NO_REFERENCED_ROW_2") {
      return new AppError("یکی از مقادیر انتخاب‌شده (شهر، محصول یا میدان) معتبر نیست. لطفاً فرم را دوباره پر کنید.", 400);
    }

    // Unknown column (migration not applied)
    if (mysqlError?.errno === 1054 || mysqlError?.code === "ER_BAD_FIELD_ERROR") {
      return new AppError(
        "ساختار پایگاه داده به‌روز نیست. لطفاً migrationهای سرور را اجرا کنید (db:migrate).",
        500,
      );
    }

    // Enum / invalid value
    if (mysqlError?.errno === 1265 || mysqlError?.code === "ER_WARN_DATA_OUT_OF_RANGE" || mysqlError?.code === "ER_TRUNCATED_WRONG_VALUE_FOR_FIELD") {
      return new AppError("یکی از مقادیر فرم (مثلاً واحد وزن) با پایگاه داده سازگار نیست.", 400);
    }

    // Not null violation
    if (isDrizzleNotNullError(error) || mysqlError?.errno === 1048 || mysqlError?.code === "ER_BAD_NULL_ERROR") {
      const column = mysqlError?.sqlMessage ?? (error as DrizzleError).column ?? "نامشخص";
      return new AppError(`فیلد ${column} نمی‌تواند خالی باشد. لطفاً مقدار مناسبی وارد کنید.`, 400);
    }

    // Validation error (e.g., from Zod in Drizzle schema)
    if (isDrizzleValidationError(error)) {
      return new AppError(
        `اطلاعات وارد شده معتبر نیستند. لطفاً داده‌ها را بررسی و اصلاح کنید. جزئیات: ${(error as Error).message}`,
        400,
      );
    }

    // Multer upload errors (e.g. unexpected file field)
    if (typeof error === "object" && error !== null && "code" in error) {
      const code = String((error as DrizzleError).code);
      if (code.startsWith("LIMIT_")) {
        if (code === "LIMIT_UNEXPECTED_FILE") {
          const field = (error as { field?: string }).field;
          return new AppError(
            field
              ? `فیلد فایل «${field}» در این درخواست مجاز نیست.`
              : "فیلد فایل ارسالی در این درخواست مجاز نیست.",
            400,
          );
        }
        if (code === "LIMIT_FILE_SIZE") {
          return new AppError("حجم فایل بیش از حد مجاز است.", 400);
        }
        if (code === "LIMIT_FILE_COUNT" || code === "LIMIT_FIELD_KEY" || code === "LIMIT_FIELD_VALUE") {
          return new AppError("تعداد یا اندازه فایل‌های ارسالی بیش از حد مجاز است.", 400);
        }
      }
    }

    // Generic database error (catch-all for other driver-specific codes)
    if (mysqlError?.code || (typeof error === "object" && error !== null && "code" in error)) {
      const dbError = mysqlError ?? (error as DrizzleError);
      return new AppError(
        `خطایی در پایگاه داده رخ داده است (کد خطا: ${dbError.code ?? dbError.errno}). لطفاً دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.`,
        500,
      );
    }

    // Generic JS error
    if (error instanceof Error) {
      return new AppError(`خطایی رخ داده است: ${error.message}`, 500);
    }

    // Unknown fallback
    return new AppError("خطای ناشناخته‌ای رخ داده است.", 500, error);
  }

  private static unwrapMysqlError(error: unknown): DrizzleError | null {
    if (!error || typeof error !== "object") return null;

    const record = error as Record<string, unknown>;
    if (typeof record.errno === "number" || typeof record.code === "string") {
      return record as DrizzleError;
    }

    if ("cause" in record && record.cause && typeof record.cause === "object") {
      return AppError.unwrapMysqlError(record.cause);
    }

    return null;
  }
}

// Type definitions (unchanged)
type DrizzleError = {
  code?: string;
  errno?: number;
  message: string;
  sqlMessage?: string;
  detail?: string;
  constraint?: string;
  table?: string;
  column?: string;
};

// Type guards (unchanged)
function isDrizzleUniqueError(error: any): error is DrizzleError {
  return error?.code === "23505"; // PostgreSQL unique constraint violation
}

function isDrizzleForeignKeyError(error: any): error is DrizzleError {
  return error?.code === "23503"; // PostgreSQL foreign key violation
}

function isDrizzleNotNullError(error: any): error is DrizzleError {
  return error?.code === "23502"; // PostgreSQL not null violation
}

function isDrizzleValidationError(error: any): boolean {
  // Drizzle often uses Zod for schema validation. ZodError has a specific name.
  return error?.name === "ZodError";
}

// ApiResponse class (unchanged, but shown for completeness in examples)
export class ApiResponse<T> {
  constructor(
    public status: "success" | "error",
    public message: string,
    public data?: T,
    public details?: any,
  ) {}

  static success<T>(data?: T, message = "با موفقیت انجام شد") {
    const serialized = serialize({ status: "success", message, data });
    return serialized.json;
  }

  static error(message = "خطایی صورت گرفته است", details?: any) {
    const response: any = { status: "error", message, data: null };
    if (details) {
      response.details = details;
    }
    const serialized = serialize(response);
    return serialized.json;
  }

  static custom<T>(status: "success" | "error", message: string, data?: T, details?: any) {
    const response: any = { status, message, data };
    if (details) {
      response.details = details;
    }
    const serialized = serialize(response);
    return serialized.json;
  }

  static fromError(error: AppError) {
    return ApiResponse.error(error.message, error.details);
  }
}
