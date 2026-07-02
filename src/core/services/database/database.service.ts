import { db } from "@/config";

export class DBService {
  private readonly db: typeof db;

  constructor() {
    this.db = db;
  }

  public static instance(): typeof db {
    return db;
  }

  public get instance(): typeof db {
    return this.db;
  }
}

export const dbServiceInstance = new DBService();
