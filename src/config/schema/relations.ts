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
  invoices,
  referralCodes,
  referrals,
  businessProfiles,
  businessCoworkers,
  productBusinessProfiles,
  inputsBusinessProfiles,
  equipmentBusinessProfiles,
  serviceProfiles,
  serviceTrustVerifications,
  serviceApplications,
  productSupplierListings,
  inputsSupplierListings,
  equipmentSupplierListings,
  serviceEquipmentOutages,
  serviceAvailabilitySlots,
  serviceOfferings,
  greenhouseInventoryItems,
  greenhouseCapacityPools,
  serviceOfferingMedia,
  servicePresence,
  serviceRequests,
  serviceRequestMedia,
  serviceQuotes,
  serviceQuoteMedia,
  serviceJobEvents,
  supplierTrustVerifications,
  adminDepartments,
  adminPermissions,
  adminStaffPermissions,
} from "@/config/schema/tables";

export const usersRelations = relations(users, ({ many, one }) => ({
  classifiedListings: many(classifiedListings),
  feedItems: many(feedItems),
  articles: many(articles),
  vendors: many(vendors),
  orders: many(orders),
  wallets: many(wallets),
  payments: many(payments),
  invoices: many(invoices, { relationName: "invoiceOwner" }),
  legacyIds: many(userLegacyIds),
  adminStaffPermissions: many(adminStaffPermissions, { relationName: "staffPermissionGrants" }),
  referralCode: one(referralCodes, {
    fields: [users.id],
    references: [referralCodes.userId],
  }),
  referralsSent: many(referrals, { relationName: "referralsSent" }),
  referralReceived: one(referrals, {
    fields: [users.id],
    references: [referrals.inviteeUserId],
    relationName: "referralReceived",
  }),
}));

export const adminDepartmentsRelations = relations(adminDepartments, ({ many }) => ({
  permissions: many(adminPermissions),
}));

export const adminPermissionsRelations = relations(adminPermissions, ({ one, many }) => ({
  department: one(adminDepartments, {
    fields: [adminPermissions.departmentId],
    references: [adminDepartments.id],
  }),
  staffGrants: many(adminStaffPermissions),
}));

export const adminStaffPermissionsRelations = relations(adminStaffPermissions, ({ one }) => ({
  user: one(users, {
    fields: [adminStaffPermissions.userId],
    references: [users.id],
    relationName: "staffPermissionGrants",
  }),
  permission: one(adminPermissions, {
    fields: [adminStaffPermissions.permissionId],
    references: [adminPermissions.id],
  }),
  grantedBy: one(users, {
    fields: [adminStaffPermissions.grantedByUserId],
    references: [users.id],
    relationName: "staffPermissionGrantedBy",
  }),
}));

export const userLegacyIdsRelations = relations(userLegacyIds, ({ one }) => ({
  user: one(users, { fields: [userLegacyIds.userId], references: [users.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, { fields: [payments.userId], references: [users.id] }),
}));

export const invoicesRelations = relations(invoices, ({ one }) => ({
  user: one(users, {
    fields: [invoices.userId],
    references: [users.id],
    relationName: "invoiceOwner",
  }),
  issuedByAdmin: one(users, {
    fields: [invoices.issuedByAdminId],
    references: [users.id],
    relationName: "invoiceIssuer",
  }),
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

export const referralCodesRelations = relations(referralCodes, ({ one }) => ({
  user: one(users, { fields: [referralCodes.userId], references: [users.id] }),
}));

export const referralsRelations = relations(referrals, ({ one }) => ({
  referrer: one(users, {
    fields: [referrals.referrerUserId],
    references: [users.id],
    relationName: "referralsSent",
  }),
  invitee: one(users, {
    fields: [referrals.inviteeUserId],
    references: [users.id],
    relationName: "referralReceived",
  }),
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
  productListings: many(productSupplierListings),
  inputsListings: many(inputsSupplierListings),
  equipmentListings: many(equipmentSupplierListings),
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

export const serviceProfilesRelations = relations(serviceProfiles, ({ one, many }) => ({
  owner: one(users, {
    fields: [serviceProfiles.ownerUserId],
    references: [users.id],
  }),
  trustVerifications: many(serviceTrustVerifications),
  applications: many(serviceApplications),
  offerings: many(serviceOfferings),
  greenhouseInventory: many(greenhouseInventoryItems),
  greenhouseCapacity: many(greenhouseCapacityPools),
  availabilitySlots: many(serviceAvailabilitySlots),
  equipmentOutages: many(serviceEquipmentOutages),
  presence: one(servicePresence, {
    fields: [serviceProfiles.id],
    references: [servicePresence.serviceProfileId],
  }),
  quotes: many(serviceQuotes),
}));

export const serviceTrustVerificationsRelations = relations(serviceTrustVerifications, ({ one }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [serviceTrustVerifications.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  user: one(users, {
    fields: [serviceTrustVerifications.userId],
    references: [users.id],
  }),
  reviewedByUser: one(users, {
    fields: [serviceTrustVerifications.reviewedBy],
    references: [users.id],
  }),
}));

export const serviceApplicationsRelations = relations(serviceApplications, ({ one }) => ({
  user: one(users, {
    fields: [serviceApplications.userId],
    references: [users.id],
  }),
  serviceProfile: one(serviceProfiles, {
    fields: [serviceApplications.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  reviewedByUser: one(users, {
    fields: [serviceApplications.reviewedBy],
    references: [users.id],
  }),
}));

export const serviceEquipmentOutagesRelations = relations(serviceEquipmentOutages, ({ one, many }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [serviceEquipmentOutages.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  blockedSlots: many(serviceAvailabilitySlots),
}));

export const serviceAvailabilitySlotsRelations = relations(serviceAvailabilitySlots, ({ one }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [serviceAvailabilitySlots.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  outage: one(serviceEquipmentOutages, {
    fields: [serviceAvailabilitySlots.outageId],
    references: [serviceEquipmentOutages.id],
  }),
  heldByQuote: one(serviceQuotes, {
    fields: [serviceAvailabilitySlots.heldByQuoteId],
    references: [serviceQuotes.id],
  }),
  bookedByRequest: one(serviceRequests, {
    fields: [serviceAvailabilitySlots.bookedByRequestId],
    references: [serviceRequests.id],
  }),
}));

export const greenhouseInventoryItemsRelations = relations(greenhouseInventoryItems, ({ one }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [greenhouseInventoryItems.serviceProfileId],
    references: [serviceProfiles.id],
  }),
}));

export const greenhouseCapacityPoolsRelations = relations(greenhouseCapacityPools, ({ one }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [greenhouseCapacityPools.serviceProfileId],
    references: [serviceProfiles.id],
  }),
}));

export const serviceOfferingsRelations = relations(serviceOfferings, ({ one, many }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [serviceOfferings.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  media: many(serviceOfferingMedia),
  quotes: many(serviceQuotes),
}));

export const serviceOfferingMediaRelations = relations(serviceOfferingMedia, ({ one }) => ({
  offering: one(serviceOfferings, {
    fields: [serviceOfferingMedia.offeringId],
    references: [serviceOfferings.id],
  }),
}));

export const servicePresenceRelations = relations(servicePresence, ({ one }) => ({
  serviceProfile: one(serviceProfiles, {
    fields: [servicePresence.serviceProfileId],
    references: [serviceProfiles.id],
  }),
}));

export const serviceRequestsRelations = relations(serviceRequests, ({ one, many }) => ({
  requester: one(users, {
    fields: [serviceRequests.requesterUserId],
    references: [users.id],
  }),
  targetServiceProfile: one(serviceProfiles, {
    fields: [serviceRequests.targetServiceProfileId],
    references: [serviceProfiles.id],
    relationName: "serviceRequestTargetProfile",
  }),
  acceptedServiceProfile: one(serviceProfiles, {
    fields: [serviceRequests.acceptedServiceProfileId],
    references: [serviceProfiles.id],
    relationName: "serviceRequestAcceptedProfile",
  }),
  targetOffering: one(serviceOfferings, {
    fields: [serviceRequests.targetOfferingId],
    references: [serviceOfferings.id],
  }),
  bookedSlot: one(serviceAvailabilitySlots, {
    fields: [serviceRequests.bookedSlotId],
    references: [serviceAvailabilitySlots.id],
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
  serviceProfile: one(serviceProfiles, {
    fields: [serviceQuotes.serviceProfileId],
    references: [serviceProfiles.id],
  }),
  offering: one(serviceOfferings, {
    fields: [serviceQuotes.offeringId],
    references: [serviceOfferings.id],
  }),
  availabilitySlot: one(serviceAvailabilitySlots, {
    fields: [serviceQuotes.availabilitySlotId],
    references: [serviceAvailabilitySlots.id],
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
