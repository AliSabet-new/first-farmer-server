import type { DBService } from "@/core";

type DbClient = DBService["instance"];
type TxClient = Parameters<Parameters<DbClient["transaction"]>[0]>[0];

export type DbOrTx = DbClient | TxClient;
