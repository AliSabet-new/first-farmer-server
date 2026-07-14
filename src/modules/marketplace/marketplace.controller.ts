import { ApiResponse, catchAsync } from "@/core";

import { marketplaceServiceInstance, MarketplaceService } from "@modules/marketplace/marketplace.service";
import type {
  CreateMarketplaceProposalSchemaType,
  CreateMarketplaceRequestSchemaType,
  UpdateMarketplaceOrderStatusSchemaType,
} from "@modules/marketplace/marketplace.dto";

export class MarketplaceController {
  constructor(private readonly service: MarketplaceService) {}

  createRequest = catchAsync<CreateMarketplaceRequestSchemaType>(async (req, res) => {
    const data = await this.service.createRequest(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "درخواست بازار ثبت شد"));
  });

  listMyRequests = catchAsync(async (req, res) => {
    const data = await this.service.listMyRequests(req.userId!);
    res.json(ApiResponse.success(data));
  });

  listIncomingRequests = catchAsync(async (req, res) => {
    const data = await this.service.listIncomingRequests(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getRequest = catchAsync(async (req, res) => {
    const data = await this.service.getRequest(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  cancelRequest = catchAsync(async (req, res) => {
    const data = await this.service.cancelRequest(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "درخواست لغو شد"));
  });

  createProposal = catchAsync<CreateMarketplaceProposalSchemaType>(async (req, res) => {
    const data = await this.service.createProposal(req.userId!, Number(req.params.id), req.body);
    res.status(201).json(ApiResponse.success(data, "پیشنهاد ثبت شد"));
  });

  listProposals = catchAsync(async (req, res) => {
    const data = await this.service.listProposals(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  acceptProposal = catchAsync(async (req, res) => {
    const data = await this.service.acceptProposal(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد پذیرفته شد"));
  });

  listMyOrders = catchAsync(async (req, res) => {
    const data = await this.service.listMyOrders(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getOrder = catchAsync(async (req, res) => {
    const data = await this.service.getOrder(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  updateOrderStatus = catchAsync<UpdateMarketplaceOrderStatusSchemaType>(async (req, res) => {
    const data = await this.service.updateOrderStatus(req.userId!, Number(req.params.id), req.body.status);
    res.json(ApiResponse.success(data, "وضعیت سفارش به‌روز شد"));
  });
}

export const marketplaceControllerInstance = new MarketplaceController(marketplaceServiceInstance);
