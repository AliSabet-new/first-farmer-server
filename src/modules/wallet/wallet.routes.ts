import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { walletControllerInstance } from "@modules/wallet/wallet.controller";
import { WalletHoldsQuery, WalletTransactionsQuery } from "@modules/wallet/wallet.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", walletControllerInstance.getWallet);
router.get(
  "/mine/transactions",
  validate({ query: WalletTransactionsQuery }),
  walletControllerInstance.listTransactions,
);
router.get(
  "/mine/holds",
  validate({ query: WalletHoldsQuery }),
  walletControllerInstance.listHolds,
);

export { router as walletRoutes };
