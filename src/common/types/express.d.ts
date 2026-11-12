export interface UploadedFileDetails {
  fieldname: string;
  originalname: string;
  filename: string;
  mimetype: string;
  size: number;
  path: string;
  ext: string;
  url: string;
  optimized?: boolean;
  originalSize?: number;
  optimizedSize?: number;
}

export type TypedFiles<T extends string> = {
  [K in T]: UploadedFileDetails[];
};

export type TypedFile = UploadedFileDetails;

export type TypedFilesArray = UploadedFileDetails[];

declare global {
  namespace Express {
    interface Request {
      userId?: number;
      role?: string;
      /** Resolved admin permission slugs for the current request (panel roles only). */
      adminPermissions?: string[];
      /** From access JWT when present; null if user has no vendor. */
      vendorId?: number | null;
      tokenId?: number;
      validatedQuery?: unknown;
      /** Anonymous analytics session id from cookie. */
      trackSessionPublicId?: string;
      /** Hashed visitor fingerprint for analytics dedupe. */
      visitorHash?: string;
      file?: UploadedFileDetails;
      files?:
        | {
            [fieldname: string]: UploadedFileDetails[];
          }
        | UploadedFileDetails[];
    }
  }
}

export {};
