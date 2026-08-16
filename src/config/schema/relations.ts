import { relations } from "drizzle-orm";

import {
  articles,
  anonymousSessions,
  businessEquipmentOfferings,
  businessCoworkers,
  businessFollows,
  businessProfiles,
  businessTypeMembers,
  businessTypes,
  catalogProducts,
  categories,
  cities,
  classifiedListings,
  eventMedia,
  events,
  ticketMessages,
  tickets,
  conversationMembers,
  conversationMessages,
  conversations,
  equipmentServiceOrders,
  equipmentServiceQuotes,
  equipmentServiceRequests,
  feedItems,
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  marketplaceOrders,
  marketplaceProposals,
  marketplaceRequests,
  orderItems,
  orders,
  priceCommodities,
  priceCommodityVariants,
  productOffers,
  supplierProductMedia,
  supplierProducts,
  products,
  provinces,
  supplierApplications,
  trackEvents,
  userLegacyIds,
  users,
  vendors,
  wallets,
  payments,
} from "@/config/schema/tables";

export const usersRelations = relations(users, ({ many, one }) => ({
  classifiedListings: many(classifiedListings),
  feedItems: many(feedItems),
  articles: many(articles),
  vendors: many(vendors),
  orders: many(orders),
  wallets: many(wallets),
  payments: many(payments),
  legacyIds: many(userLegacyIds),
  businessProfiles: many(businessProfiles),
  businessFollows: many(businessFollows),
  supplierApplications: many(supplierApplications),
}));

export const userLegacyIdsRelations = relations(userLegacyIds, ({ one }) => ({
  user: one(users, { fields: [userLegacyIds.userId], references: [users.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, { fields: [payments.userId], references: [users.id] }),
}));

export const conversationsRelations = relations(conversations, ({ many }) => ({
  members: many(conversationMembers),
  messages: many(conversationMessages),
}));

export const equipmentServiceRequestsRelations = relations(equipmentServiceRequests, ({ many, one }) => ({
  quotes: many(equipmentServiceQuotes),
  order: one(equipmentServiceOrders),
  requester: one(users, { fields: [equipmentServiceRequests.userId], references: [users.id] }),
  targetBusiness: one(businessProfiles, {
    fields: [equipmentServiceRequests.targetBusinessId],
    references: [businessProfiles.id],
  }),
  targetOffering: one(businessEquipmentOfferings, {
    fields: [equipmentServiceRequests.targetOfferingId],
    references: [businessEquipmentOfferings.id],
  }),
}));

export const equipmentServiceQuotesRelations = relations(equipmentServiceQuotes, ({ one }) => ({
  request: one(equipmentServiceRequests, {
    fields: [equipmentServiceQuotes.requestId],
    references: [equipmentServiceRequests.id],
  }),
  order: one(equipmentServiceOrders),
  provider: one(users, {
    fields: [equipmentServiceQuotes.providerUserId],
    references: [users.id],
  }),
  business: one(businessProfiles, {
    fields: [equipmentServiceQuotes.businessId],
    references: [businessProfiles.id],
  }),
  offering: one(businessEquipmentOfferings, {
    fields: [equipmentServiceQuotes.offeringId],
    references: [businessEquipmentOfferings.id],
  }),
}));

export const equipmentServiceOrdersRelations = relations(equipmentServiceOrders, ({ one }) => ({
  request: one(equipmentServiceRequests, {
    fields: [equipmentServiceOrders.requestId],
    references: [equipmentServiceRequests.id],
  }),
  quote: one(equipmentServiceQuotes, {
    fields: [equipmentServiceOrders.quoteId],
    references: [equipmentServiceQuotes.id],
  }),
  business: one(businessProfiles, {
    fields: [equipmentServiceOrders.businessId],
    references: [businessProfiles.id],
  }),
  requester: one(users, {
    fields: [equipmentServiceOrders.requesterUserId],
    references: [users.id],
  }),
  provider: one(users, {
    fields: [equipmentServiceOrders.providerUserId],
    references: [users.id],
  }),
}));

export const vendorsRelations = relations(vendors, ({ many }) => ({
  products: many(products),
  orders: many(orders),
}));

export const productsRelations = relations(products, ({ many }) => ({
  orderItems: many(orderItems),
}));

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const marketHubsRelations = relations(marketHubs, ({ many }) => ({
  trackedItems: many(marketHubTrackedItems),
  priceSnapshots: many(marketPriceSnapshots),
}));

export const priceCommoditiesRelations = relations(priceCommodities, ({ many }) => ({
  variants: many(priceCommodityVariants),
  trackedItems: many(marketHubTrackedItems),
  priceSnapshots: many(marketPriceSnapshots),
}));

export const priceCommodityVariantsRelations = relations(priceCommodityVariants, ({ many }) => ({
  trackedItems: many(marketHubTrackedItems),
  priceSnapshots: many(marketPriceSnapshots),
}));

export const anonymousSessionsRelations = relations(anonymousSessions, ({ many }) => ({
  events: many(trackEvents),
}));

export const provincesRelations = relations(provinces, ({ many }) => ({
  cities: many(cities),
}));

export const citiesRelations = relations(cities, ({ one }) => ({
  province: one(provinces, { fields: [cities.provinceId], references: [provinces.id] }),
}));

export const eventsRelations = relations(events, ({ many }) => ({
  media: many(eventMedia),
}));

export const eventMediaRelations = relations(eventMedia, ({ one }) => ({
  event: one(events, { fields: [eventMedia.eventId], references: [events.id] }),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  user: one(users, { fields: [tickets.userId], references: [users.id] }),
  assignee: one(users, { fields: [tickets.assignedToId], references: [users.id] }),
  messages: many(ticketMessages),
}));

export const ticketMessagesRelations = relations(ticketMessages, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketMessages.ticketId], references: [tickets.id] }),
  sender: one(users, { fields: [ticketMessages.senderId], references: [users.id] }),
}));

export const businessTypesRelations = relations(businessTypes, ({ many }) => ({
  members: many(businessTypeMembers),
}));

export const businessProfilesRelations = relations(businessProfiles, ({ one, many }) => ({
  owner: one(users, { fields: [businessProfiles.ownerUserId], references: [users.id] }),
  types: many(businessTypeMembers),
  supplierProducts: many(supplierProducts),
  productOffers: many(productOffers),
  equipmentOfferings: many(businessEquipmentOfferings),
  proposals: many(marketplaceProposals),
  followers: many(businessFollows),
  coworkers: many(businessCoworkers),
}));

export const businessFollowsRelations = relations(businessFollows, ({ one }) => ({
  follower: one(users, {
    fields: [businessFollows.followerId],
    references: [users.id],
  }),
  business: one(businessProfiles, {
    fields: [businessFollows.businessId],
    references: [businessProfiles.id],
  }),
}));

export const businessCoworkersRelations = relations(businessCoworkers, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [businessCoworkers.businessId],
    references: [businessProfiles.id],
  }),
}));

export const businessEquipmentOfferingsRelations = relations(businessEquipmentOfferings, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [businessEquipmentOfferings.businessId],
    references: [businessProfiles.id],
  }),
}));

export const businessTypeMembersRelations = relations(businessTypeMembers, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [businessTypeMembers.businessId],
    references: [businessProfiles.id],
  }),
  type: one(businessTypes, {
    fields: [businessTypeMembers.typeId],
    references: [businessTypes.id],
  }),
}));

export const supplierApplicationsRelations = relations(supplierApplications, ({ one }) => ({
  user: one(users, { fields: [supplierApplications.userId], references: [users.id] }),
  businessProfile: one(businessProfiles, {
    fields: [supplierApplications.businessProfileId],
    references: [businessProfiles.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  supplierProducts: many(supplierProducts),
}));

export const catalogProductsRelations = relations(catalogProducts, ({ many }) => ({
  supplierProducts: many(supplierProducts),
  offers: many(productOffers),
  requests: many(marketplaceRequests),
}));

export const supplierProductsRelations = relations(supplierProducts, ({ one, many }) => ({
  business: one(businessProfiles, {
    fields: [supplierProducts.businessId],
    references: [businessProfiles.id],
  }),
  category: one(categories, {
    fields: [supplierProducts.categoryId],
    references: [categories.id],
  }),
  catalogProduct: one(catalogProducts, {
    fields: [supplierProducts.catalogProductId],
    references: [catalogProducts.id],
  }),
  media: many(supplierProductMedia),
  proposals: many(marketplaceProposals),
}));

export const supplierProductMediaRelations = relations(supplierProductMedia, ({ one }) => ({
  supplierProduct: one(supplierProducts, {
    fields: [supplierProductMedia.supplierProductId],
    references: [supplierProducts.id],
  }),
}));

export const productOffersRelations = relations(productOffers, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [productOffers.businessId],
    references: [businessProfiles.id],
  }),
  catalogProduct: one(catalogProducts, {
    fields: [productOffers.catalogProductId],
    references: [catalogProducts.id],
  }),
}));

export const marketplaceRequestsRelations = relations(marketplaceRequests, ({ one, many }) => ({
  requester: one(users, {
    fields: [marketplaceRequests.requesterUserId],
    references: [users.id],
  }),
  targetBusiness: one(businessProfiles, {
    fields: [marketplaceRequests.targetBusinessId],
    references: [businessProfiles.id],
  }),
  catalogProduct: one(catalogProducts, {
    fields: [marketplaceRequests.catalogProductId],
    references: [catalogProducts.id],
  }),
  supplierProduct: one(supplierProducts, {
    fields: [marketplaceRequests.supplierProductId],
    references: [supplierProducts.id],
  }),
  proposals: many(marketplaceProposals),
  orders: many(marketplaceOrders),
}));

export const marketplaceProposalsRelations = relations(marketplaceProposals, ({ one }) => ({
  request: one(marketplaceRequests, {
    fields: [marketplaceProposals.requestId],
    references: [marketplaceRequests.id],
  }),
  business: one(businessProfiles, {
    fields: [marketplaceProposals.businessId],
    references: [businessProfiles.id],
  }),
  supplierProduct: one(supplierProducts, {
    fields: [marketplaceProposals.supplierProductId],
    references: [supplierProducts.id],
  }),
}));

export const marketplaceOrdersRelations = relations(marketplaceOrders, ({ one }) => ({
  request: one(marketplaceRequests, {
    fields: [marketplaceOrders.requestId],
    references: [marketplaceRequests.id],
  }),
  proposal: one(marketplaceProposals, {
    fields: [marketplaceOrders.proposalId],
    references: [marketplaceProposals.id],
  }),
  business: one(businessProfiles, {
    fields: [marketplaceOrders.businessId],
    references: [businessProfiles.id],
  }),
  requester: one(users, {
    fields: [marketplaceOrders.requesterUserId],
    references: [users.id],
  }),
}));
