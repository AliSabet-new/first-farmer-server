import type { Request } from "express";
import type { UploadedFileDetails, TypedFiles, TypedFile, TypedFilesArray } from "@/common/types/express";

export class FileHelpers {
  getFileByField<T extends string>(req: Request, fieldName: T): UploadedFileDetails | undefined {
    return this.getFilesByField(req, fieldName)[0];
  }

  getFilesByField<T extends string>(req: Request, fieldName: T): UploadedFileDetails[] {
    if (req.file && req.file.fieldname === fieldName) {
      return [req.file as unknown as UploadedFileDetails];
    }

    if (!req.files) {
      return [];
    }

    if (Array.isArray(req.files)) {
      return (req.files as UploadedFileDetails[]).filter((file) => file.fieldname === fieldName);
    }

    if (typeof req.files === "object") {
      const files = req.files as unknown as { [key: string]: UploadedFileDetails[] };
      return files[fieldName] || [];
    }

    return [];
  }

  getTypedFiles<T extends string>(req: Request, fieldNames: readonly T[]): TypedFiles<T> {
    if (!req.files || typeof req.files !== "object" || Array.isArray(req.files)) {
      throw new Error(`Expected files object with fields: ${fieldNames.join(", ")}`);
    }

    const files = req.files as unknown as { [key: string]: UploadedFileDetails[] };

    for (const fieldName of fieldNames) {
      if (!files[fieldName] || !Array.isArray(files[fieldName])) {
        throw new Error(`Missing required file field: ${fieldName}`);
      }
    }

    return files as TypedFiles<T>;
  }

  getTypedFilesOptional<T extends string>(req: Request, fieldNames: readonly T[]): TypedFiles<T> {
    if (!req.files || typeof req.files !== "object" || Array.isArray(req.files)) {
      const emptyFiles = {} as TypedFiles<T>;
      for (const fieldName of fieldNames) {
        emptyFiles[fieldName] = [];
      }
      return emptyFiles;
    }

    const files = req.files as unknown as { [key: string]: UploadedFileDetails[] };

    const result = {} as TypedFiles<T>;
    for (const fieldName of fieldNames) {
      result[fieldName] = files[fieldName] || [];
    }

    return result;
  }

  getTypedFile(req: Request): TypedFile {
    if (!req.file) {
      throw new Error("Expected single file but none found");
    }
    return req.file as unknown as UploadedFileDetails;
  }

  getTypedFilesArray(req: Request): TypedFilesArray {
    if (!req.files || !Array.isArray(req.files)) {
      throw new Error("Expected files array but found object or undefined");
    }
    return req.files as unknown as UploadedFileDetails[];
  }
}

export const fileHelpers = new FileHelpers();
