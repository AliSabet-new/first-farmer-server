import { ErrorDefinitions } from "@/common";
import { AppError } from "@/core/api/api-response";
import { catchAsync } from "@/core/utils/catch-async";

import type { ZodError } from "zod";
import type { ValidateOptions } from "@/core/middlewares/validate/request-validate-types";

/** Returns a mutable deep copy to avoid assigning frozen/readonly Zod output to req. */
function mutableCopy<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) return value.map((item) => mutableCopy(item)) as T;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as object)) {
    out[key] = mutableCopy((value as Record<string, unknown>)[key]);
  }
  return out as T;
}

function getUnrecognizedKeysMessage(error: ZodError): string | null {
  const extraKeys = error.issues.filter((issue) => issue.code === "unrecognized_keys").flatMap((issue) => issue.keys ?? []);

  if (extraKeys.length > 0) {
    return `فیلد(های) نامعتبر ارسال شده‌اند: ${extraKeys.join("، ")}`;
  }

  return null;
}

export const validate = <TBody, TParams, TQuery>(validateOptions?: ValidateOptions<TBody, TParams, TQuery>) =>
  catchAsync(async (req, res, next) => {
    if (validateOptions?.body) {
      const result = validateOptions.body.safeParse(req.body);

      if (!result.success) {
        const extraFieldMsg = getUnrecognizedKeysMessage(result.error);
        return next(
          new AppError(
            extraFieldMsg ?? "خطا در اعتبارسنجی داده‌های ارسال‌شده در بدنه درخواست.",
            ErrorDefinitions.Validation.Invalid[1],
            result.error.flatten().fieldErrors,
          ),
        );
      }

      // Assign a mutable copy so downstream code never hits readonly/frozen Zod output
      req.body = mutableCopy(result.data) as typeof result.data;
    }

    if (validateOptions?.params) {
      const result = validateOptions.params.safeParse(req.params);

      if (!result.success) {
        const extraFieldMsg = getUnrecognizedKeysMessage(result.error);
        return next(
          new AppError(
            extraFieldMsg ?? "پارامترهای آدرس به درستی وارد نشده‌اند.",
            ErrorDefinitions.Validation.Invalid[1],
            result.error.flatten().fieldErrors,
          ),
        );
      }

      (req as any).validatedParams = mutableCopy(result.data) as typeof result.data;
    }

    if (validateOptions?.query) {
      const validateQuery = validateOptions.query.safeParse(req.query);

      if (!validateQuery.success) {
        return next(new AppError(validateQuery.error.message, ErrorDefinitions.Validation.Invalid[1]));
      }
      // req.query can be readonly (e.g. under some routers); store on a custom property
      (req as any).validatedQuery = mutableCopy(validateQuery.data) as typeof validateQuery.data;
    }

    next();
  });
