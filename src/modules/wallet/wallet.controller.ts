import { ApiResponse, catchAsync } from "@/core";

import { WalletService, walletServiceInstance } from "@modules/wallet/wallet.service";
import type { WalletHoldsQueryType, WalletTransactionsQueryType } from "@modules/wallet/wallet.dto";

export class WalletController {
  constructor(private readonly service: WalletService) {}

  getWallet = catchAsync(async (req, res) => {
    const data = await this.service.getWallet(req.userId!);
    res.json(ApiResponse.success(data));
  });

  listTransactions = catchAsync(async (req, res) => {
    const query: WalletTransactionsQueryType =
      (req.validatedQuery as WalletTransactionsQueryType | undefined) ?? { page: 0, limit: 20 };
    const result = await this.service.listTransactions(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  listHolds = catchAsync(async (req, res) => {
    const query: WalletHoldsQueryType =
      (req.validatedQuery as WalletHoldsQueryType | undefined) ?? { page: 0, limit: 20 };
    const result = await this.service.listHolds(req.userId!, query);
    res.json(ApiResponse.success(result));
  });
}

export const walletControllerInstance = new WalletController(walletServiceInstance);
