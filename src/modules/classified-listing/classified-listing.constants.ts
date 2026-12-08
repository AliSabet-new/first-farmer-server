import { classifiedListings, users } from "@/config";

export const CLASSIFIED_LIST_SELECT = {
  id: classifiedListings.id,
  userId: classifiedListings.userId,
  title: classifiedListings.title,
  listingType: classifiedListings.listingType,
  price: classifiedListings.price,
  isFixedPrice: classifiedListings.isFixedPrice,
  isNegotiable: classifiedListings.isNegotiable,
  isExchangeable: classifiedListings.isExchangeable,
  discount: classifiedListings.discount,
  cityId: classifiedListings.cityId,
  provinceId: classifiedListings.provinceId,
  categoryId: classifiedListings.categoryId,
  publishedAt: classifiedListings.publishedAt,
  expiresAt: classifiedListings.expiresAt,
  viewCount: classifiedListings.viewCount,
  createdAt: classifiedListings.createdAt,
  promotionTier: classifiedListings.promotionTier,
  promotionUntil: classifiedListings.promotionUntil,
  promotionDiscountPercent: classifiedListings.promotionDiscountPercent,
  promotionStyleBadge: classifiedListings.promotionStyleBadge,
};

export const CLASSIFIED_DETAIL_SELECT = {
  ...CLASSIFIED_LIST_SELECT,
  description: classifiedListings.description,
  latitude: classifiedListings.latitude,
  longitude: classifiedListings.longitude,
  address: classifiedListings.address,
  district: classifiedListings.district,
  contactPhone: classifiedListings.contactPhone,
  status: classifiedListings.status,
  approvalStatus: classifiedListings.approvalStatus,
  approvalRejectReason: classifiedListings.approvalRejectReason,
  archivedAt: classifiedListings.archivedAt,
  lastBumpedAt: classifiedListings.lastBumpedAt,
  updatedAt: classifiedListings.updatedAt,
};

export const CLASSIFIED_ADMIN_LIST_SELECT = {
  ...CLASSIFIED_DETAIL_SELECT,
  userPhone: users.phone,
  userFirstName: users.firstName,
  userLastName: users.lastName,
};
