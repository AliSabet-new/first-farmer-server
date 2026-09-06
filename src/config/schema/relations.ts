import { relations } from "drizzle-orm";

import {
  articles,
  anonymousSessions,
  cities,
  classifiedListings,
  eventMedia,
  events,
  ticketMessages,
  tickets,
  conversationMembers,
  conversationMessages,
  conversations,
  feedItems,
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  orderItems,
  orders,
  priceCommodities,
  priceCommodityVariants,
  products,
  provinces,
  trackEvents,
  userLegacyIds,
  users,
  vendors,
  wallets,
  walletHolds,
  walletTransactions,
  payments,
  businessProfiles,
  businessCoworkers,
  productBusinessProfiles,
  inputsBusinessProfiles,
  equipmentBusinessProfiles,
  serviceBusinessProfiles,
  productSupplierListings,
  inputsSupplierListings,
  equipmentSupplierListings,
  serviceOfferings,
  serviceOfferingMedia,
  servicePresence,
  serviceRequests,
  serviceRequestMedia,
  serviceQuotes,
  serviceQuoteMedia,
  serviceJobEvents,
  supplierTrustVerifications,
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
}));

export const userLegacyIdsRelations = relations(userLegacyIds, ({ one }) => ({
  user: one(users, { fields: [userLegacyIds.userId], references: [users.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, { fields: [payments.userId], references: [users.id] }),
}));

export const walletsRelations = relations(wallets, ({ one, many }) => ({
  user: one(users, { fields: [wallets.userId], references: [users.id] }),
  holds: many(walletHolds),
  transactions: many(walletTransactions),
}));

export const walletHoldsRelations = relations(walletHolds, ({ one, many }) => ({
  wallet: one(wallets, { fields: [walletHolds.walletId], references: [wallets.id] }),
  user: one(users, { fields: [walletHolds.userId], references: [users.id] }),
  transactions: many(walletTransactions),
}));

export const walletTransactionsRelations = relations(walletTransactions, ({ one }) => ({
  wallet: one(wallets, { fields: [walletTransactions.walletId], references: [wallets.id] }),
  hold: one(walletHolds, { fields: [walletTransactions.holdId], references: [walletHolds.id] }),
}));

export const conversationsRelations = relations(conversations, ({ many }) => ({
  members: many(conversationMembers),
  messages: many(conversationMessages),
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

export const businessProfilesRelations = relations(businessProfiles, ({ one, many }) => ({
  owner: one(users, { fields: [businessProfiles.ownerUserId], references: [users.id] }),
  productChild: one(productBusinessProfiles, {
    fields: [businessProfiles.id],
    references: [productBusinessProfiles.businessId],
  }),
  inputsChild: one(inputsBusinessProfiles, {
    fields: [businessProfiles.id],
    references: [inputsBusinessProfiles.businessId],
  }),
  equipmentChild: one(equipmentBusinessProfiles, {
    fields: [businessProfiles.id],
    references: [equipmentBusinessProfiles.businessId],
  }),
  serviceChild: one(serviceBusinessProfiles, {
    fields: [businessProfiles.id],
    references: [serviceBusinessProfiles.businessId],
  }),
  productListings: many(productSupplierListings),
  inputsListings: many(inputsSupplierListings),
  equipmentListings: many(equipmentSupplierListings),
  serviceOfferings: many(serviceOfferings),
  trustVerifications: many(supplierTrustVerifications),
  coworkers: many(businessCoworkers),
}));

export const businessCoworkersRelations = relations(businessCoworkers, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [businessCoworkers.businessId],
    references: [businessProfiles.id],
  }),
}));

export const supplierTrustVerificationsRelations = relations(supplierTrustVerifications, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [supplierTrustVerifications.businessId],
    references: [businessProfiles.id],
  }),
  user: one(users, {
    fields: [supplierTrustVerifications.userId],
    references: [users.id],
  }),
}));

export const productBusinessProfilesRelations = relations(productBusinessProfiles, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [productBusinessProfiles.businessId],
    references: [businessProfiles.id],
  }),
}));

export const inputsBusinessProfilesRelations = relations(inputsBusinessProfiles, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [inputsBusinessProfiles.businessId],
    references: [businessProfiles.id],
  }),
}));

export const equipmentBusinessProfilesRelations = relations(equipmentBusinessProfiles, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [equipmentBusinessProfiles.businessId],
    references: [businessProfiles.id],
  }),
}));

export const productSupplierListingsRelations = relations(productSupplierListings, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [productSupplierListings.businessId],
    references: [businessProfiles.id],
  }),
}));

export const inputsSupplierListingsRelations = relations(inputsSupplierListings, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [inputsSupplierListings.businessId],
    references: [businessProfiles.id],
  }),
}));

export const equipmentSupplierListingsRelations = relations(equipmentSupplierListings, ({ one }) => ({
  business: one(businessProfiles, {
    fields: [equipmentSupplierListings.businessId],
    references: [businessProfiles.id],
  }),
}));

export const serviceBusinessProfilesRelations = relations(serviceBusinessProfiles, ({ one, many }) => ({
  business: one(businessProfiles, {
    fields: [serviceBusinessProfiles.businessId],
    references: [businessProfiles.id],
  }),
  offerings: many(serviceOfferings),
}));

export const serviceOfferingsRelations = relations(serviceOfferings, ({ one, many }) => ({
  business: one(businessProfiles, {
    fields: [serviceOfferings.businessId],
    references: [businessProfiles.id],
  }),
  media: many(serviceOfferingMedia),
  presence: one(servicePresence, {
    fields: [serviceOfferings.id],
    references: [servicePresence.offeringId],
  }),
  quotes: many(serviceQuotes),
}));

export const serviceOfferingMediaRelations = relations(serviceOfferingMedia, ({ one }) => ({
  offering: one(serviceOfferings, {
    fields: [serviceOfferingMedia.offeringId],
    references: [serviceOfferings.id],
  }),
}));

export const servicePresenceRelations = relations(servicePresence, ({ one }) => ({
  offering: one(serviceOfferings, {
    fields: [servicePresence.offeringId],
    references: [serviceOfferings.id],
  }),
  business: one(businessProfiles, {
    fields: [servicePresence.businessId],
    references: [businessProfiles.id],
  }),
}));

export const serviceRequestsRelations = relations(serviceRequests, ({ one, many }) => ({
  requester: one(users, {
    fields: [serviceRequests.requesterUserId],
    references: [users.id],
  }),
  targetBusiness: one(businessProfiles, {
    fields: [serviceRequests.targetBusinessId],
    references: [businessProfiles.id],
  }),
  targetOffering: one(serviceOfferings, {
    fields: [serviceRequests.targetOfferingId],
    references: [serviceOfferings.id],
  }),
  media: many(serviceRequestMedia),
  quotes: many(serviceQuotes),
  jobEvents: many(serviceJobEvents),
}));

export const serviceRequestMediaRelations = relations(serviceRequestMedia, ({ one }) => ({
  request: one(serviceRequests, {
    fields: [serviceRequestMedia.requestId],
    references: [serviceRequests.id],
  }),
}));

export const serviceQuotesRelations = relations(serviceQuotes, ({ one, many }) => ({
  request: one(serviceRequests, {
    fields: [serviceQuotes.requestId],
    references: [serviceRequests.id],
  }),
  business: one(businessProfiles, {
    fields: [serviceQuotes.businessId],
    references: [businessProfiles.id],
  }),
  offering: one(serviceOfferings, {
    fields: [serviceQuotes.offeringId],
    references: [serviceOfferings.id],
  }),
  media: many(serviceQuoteMedia),
}));

export const serviceQuoteMediaRelations = relations(serviceQuoteMedia, ({ one }) => ({
  quote: one(serviceQuotes, {
    fields: [serviceQuoteMedia.quoteId],
    references: [serviceQuotes.id],
  }),
}));

export const serviceJobEventsRelations = relations(serviceJobEvents, ({ one }) => ({
  request: one(serviceRequests, {
    fields: [serviceJobEvents.requestId],
    references: [serviceRequests.id],
  }),
  quote: one(serviceQuotes, {
    fields: [serviceJobEvents.quoteId],
    references: [serviceQuotes.id],
  }),
  actor: one(users, {
    fields: [serviceJobEvents.actorUserId],
    references: [users.id],
  }),
}));
