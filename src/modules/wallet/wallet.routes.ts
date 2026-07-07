import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { walletControllerInstance } from "@modules/wallet/wallet.controller";
import { WalletDepositBodySchema, WalletTransactionsQuery } from "@modules/wallet/wallet.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", walletControllerInstance.getWallet);
router.get(
  "/mine/transactions",
  validate({ query: WalletTransactionsQuery }),
  walletControllerInstance.listTransactions,
);
router.post("/mine/deposit", validate({ body: WalletDepositBodySchema }), walletControllerInstance.deposit);

export { router as walletRoutes };
