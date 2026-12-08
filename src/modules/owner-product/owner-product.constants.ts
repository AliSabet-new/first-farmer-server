import { ownerProductRegistrations, users } from "@/config";

export const OWNER_PRODUCT_LIST_SELECT = {
  id: ownerProductRegistrations.id,
  userId: ownerProductRegistrations.userId,
  orderCode: ownerProductRegistrations.orderCode,
  title: ownerProductRegistrations.title,
  price: ownerProductRegistrations.price,
  weight: ownerProductRegistrations.weight,
  weightUnit: ownerProductRegistrations.weightUnit,
  isFixedPrice: ownerProductRegistrations.isFixedPrice,
  isNegotiable: ownerProductRegistrations.isNegotiable,
  isExchangeable: ownerProductRegistrations.isExchangeable,
  discount: ownerProductRegistrations.discount,
  cityId: ownerProductRegistrations.cityId,
  categoryId: ownerProductRegistrations.categoryId,
  publishedAt: ownerProductRegistrations.publishedAt,
  expiresAt: ownerProductRegistrations.expiresAt,
  viewCount: ownerProductRegistrations.viewCount,
  plantedAt: ownerProductRegistrations.plantedAt,
  harvestedAt: ownerProductRegistrations.harvestedAt,
  processStatus: ownerProductRegistrations.processStatus,
  preSaleDays: ownerProductRegistrations.preSaleDays,
  harvestWindowDays: ownerProductRegistrations.harvestWindowDays,
  createdAt: ownerProductRegistrations.createdAt,
  promotionTier: ownerProductRegistrations.promotionTier,
  promotionUntil: ownerProductRegistrations.promotionUntil,
  promotionDiscountPercent: ownerProductRegistrations.promotionDiscountPercent,
  promotionStyleBadge: ownerProductRegistrations.promotionStyleBadge,
};

export const OWNER_PRODUCT_DETAIL_SELECT = {
  ...OWNER_PRODUCT_LIST_SELECT,
  description: ownerProductRegistrations.description,
  phone: ownerProductRegistrations.phone,
  latitude: ownerProductRegistrations.latitude,
  longitude: ownerProductRegistrations.longitude,
  address: ownerProductRegistrations.address,
  district: ownerProductRegistrations.district,
  status: ownerProductRegistrations.status,
  archivedAt: ownerProductRegistrations.archivedAt,
  lastBumpedAt: ownerProductRegistrations.lastBumpedAt,
  approvalStatus: ownerProductRegistrations.approvalStatus,
  approvalRejectReason: ownerProductRegistrations.approvalRejectReason,
  updatedAt: ownerProductRegistrations.updatedAt,
};

export const OWNER_PRODUCT_ADMIN_LIST_SELECT = {
  ...OWNER_PRODUCT_DETAIL_SELECT,
  userPhone: users.phone,
  userFirstName: users.firstName,
  userLastName: users.lastName,
};
