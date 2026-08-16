import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { walletControllerInstance } from "@modules/wallet/wallet.controller";
import { WalletTransactionsQuery } from "@modules/wallet/wallet.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", walletControllerInstance.getWallet);
router.get(
  "/mine/transactions",
  validate({ query: WalletTransactionsQuery }),
  walletControllerInstance.listTransactions,
);

export { router as walletRoutes };
