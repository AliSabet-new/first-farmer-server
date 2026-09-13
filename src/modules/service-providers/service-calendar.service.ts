import { and, asc, count, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";

import {
  serviceProfiles,
  serviceAvailabilitySlots,
  serviceEquipmentOutages,
  serviceJobEvents,
  serviceQuotes,
  serviceRequests,
} from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { conversationServiceInstance } from "@modules/conversation";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import {
  isLegacyIsoDelayNote,
  readRescheduleProposal,
  withRescheduleProposal,
  withoutRescheduleProposal,
} from "@modules/service-providers/service.utils";
import type {
  CreateAvailabilitySlotSchemaType,
  CreateEquipmentOutageSchemaType,
  ListAvailabilitySlotsQuerySchemaType,
  UpdateAvailabilitySlotSchemaType,
} from "@modules/service-providers/service.dto";

type SlotRow = typeof serviceAvailabilitySlots.$inferSelect;
type OutageRow = typeof serviceEquipmentOutages.$inferSelect;

type SlotJobSummary = {
  id: number;
  title: string;
  status: string;
  category: string;
  jobLatitude: string | null;
  jobLongitude: string | null;
  conversationPublicId: string | null;
  proposedRescheduleFrom: string | null;
  proposedRescheduleTo: string | null;
  delayNote: string | null;
};

/** Occupancy statuses that block bidding into a time range. */
const BUSY_STATUSES = ["HELD", "BOOKED", "BLOCKED"] as const;

export class ServiceCalendarService {
  constructor(private readonly db: DBService) {}

  /* ─── Availability slots (FREE capacity) ───────────────────────────────── */

  async listMine(userId: number, query: ListAvailabilitySlotsQuerySchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const where = and(
      eq(serviceAvailabilitySlots.serviceProfileId, profile.id),
      isNull(serviceAvailabilitySlots.deletedAt),
      query.status ? eq(serviceAvailabilitySlots.status, query.status) : undefined,
      query.from ? gt(serviceAvailabilitySlots.endsAt, query.from) : undefined,
      query.to ? lt(serviceAvailabilitySlots.startsAt, query.to) : undefined,
    );

    const rows = await this.db.instance
      .select()
      .from(serviceAvailabilitySlots)
      .where(where)
      .orderBy(asc(serviceAvailabilitySlots.startsAt))
      .limit(query.limit)
      .offset(query.page * query.limit);

    const jobMap = await this.loadSlotJobSummaries(
      rows
        .map((row) => row.bookedByRequestId)
        .filter((id): id is number => id != null),
    );

    return {
      data: rows.map((row) =>
        this.serializeSlot(
          row,
          row.bookedByRequestId != null ? (jobMap.get(row.bookedByRequestId) ?? null) : null,
        ),
      ),
    };
  }

  /**
   * Owner/provider tooling only (via authenticated manage routes).
   * Phase 1 public HTTP surface returns empty via controller — do not call this
   * from farmer-facing public endpoints.
   * Returns FREE capacity plus BOOKED / HELD / BLOCKED occupancy + outages.
   */
  async listPublicFreeSlots(query: {
    serviceProfileId: number;
    from?: Date;
    to?: Date;
    limit?: number;
  }) {
    const profile = await serviceProfileServiceInstance.requireActiveById(query.serviceProfileId);
    const now = new Date();
    const from = query.from && query.from > now ? query.from : now;
    const limit = Math.min(Math.max(query.limit ?? 90, 1), 200);
    const horizon =
      query.to ?? new Date(Date.now() + 180 * 86400000);

    const where = and(
      eq(serviceAvailabilitySlots.serviceProfileId, profile.id),
      inArray(serviceAvailabilitySlots.status, ["FREE", "BOOKED", "HELD", "BLOCKED"]),
      isNull(serviceAvailabilitySlots.deletedAt),
      gt(serviceAvailabilitySlots.endsAt, from),
      lt(serviceAvailabilitySlots.startsAt, horizon),
    );

    const rows = await this.db.instance
      .select()
      .from(serviceAvailabilitySlots)
      .where(where)
      .orderBy(asc(serviceAvailabilitySlots.startsAt))
      .limit(limit);

    const outageRows = await this.db.instance
      .select()
      .from(serviceEquipmentOutages)
      .where(
        and(
          eq(serviceEquipmentOutages.serviceProfileId, profile.id),
          eq(serviceEquipmentOutages.status, "ACTIVE"),
          isNull(serviceEquipmentOutages.deletedAt),
          lt(serviceEquipmentOutages.startsAt, horizon),
          gt(serviceEquipmentOutages.endsAt, from),
        ),
      )
      .orderBy(asc(serviceEquipmentOutages.startsAt))
      .limit(50);

    const outages = outageRows.map((row) => this.serializeOutage(row));
    const nowMs = Date.now();
    const activeOutage =
      outages.find((row) => {
        const start = new Date(row.startsAt).getTime();
        const end = new Date(row.endsAt).getTime();
        return Number.isFinite(start) && Number.isFinite(end) && start <= nowMs && nowMs < end;
      }) ?? null;

    return {
      serviceProfileId: profile.id,
      data: rows.map((row) => this.serializeSlot(row)),
      outages,
      activeOutage,
    };
  }

  async createFreeSlot(userId: number, data: CreateAvailabilitySlotSchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    this.assertRange(data.startsAt, data.endsAt);
    const status = data.status ?? "FREE";

    // Job occupancy cannot be overwritten from the paint UI.
    const jobConflict = await this.findBusyOverlap(
      profile.id,
      data.startsAt,
      data.endsAt,
      null,
      ["HELD", "BOOKED"],
    );
    if (jobConflict) {
      throw new AppError(
        "این بازه با کار برنامه‌ریزی‌شده هم‌پوشانی دارد و قابل تغییر نیست.",
        409,
      );
    }

    if (status === "FREE") {
      // Clearing capacity: carve outages and replace editable FREE/BLOCKED in-window,
      // keeping left/right remnants so adjacent days stay painted.
      await this.carveOutagesForWindow(profile.id, data.startsAt, data.endsAt);
      await this.replaceEditableCapacity(profile.id, data.startsAt, data.endsAt);
    } else if (status === "BLOCKED") {
      // Manual block replaces free/manual-block capacity (not job holds / outages).
      await this.replaceEditableCapacity(profile.id, data.startsAt, data.endsAt);
    } else if (status === "BOOKED") {
      // Provider paints personal/manual work (no linked marketplace request).
      const hardConflict = await this.findBusyOverlap(
        profile.id,
        data.startsAt,
        data.endsAt,
        null,
        ["HELD", "BOOKED", "BLOCKED"],
      );
      if (
        hardConflict &&
        !(
          hardConflict.status === "BOOKED" &&
          hardConflict.bookedByRequestId == null
        )
      ) {
        throw new AppError(
          "این نوبت با کار پذیرفته‌شده یا بازه مسدود هم‌پوشانی دارد. نوبت دیگری در همان روز ممکن است آزاد باشد.",
          409,
        );
      }
      await this.replaceEditableCapacity(profile.id, data.startsAt, data.endsAt);
    } else {
      throw new AppError("وضعیت بازه نامعتبر است.", 400);
    }

    const [inserted] = await this.db.instance
      .insert(serviceAvailabilitySlots)
      .values({
        serviceProfileId: profile.id,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        status,
        note:
          data.note?.trim() ||
          (status === "BOOKED" ? "کار دستی" : null),
      })
      .$returningId();

    return this.getOwnedSlot(profile.id, inserted.id);
  }

  async updateSlot(userId: number, slotId: number, data: UpdateAvailabilitySlotSchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const slot = await this.requireOwnedSlot(profile.id, slotId);

    if (slot.status === "BOOKED" || slot.status === "HELD") {
      throw new AppError("اسلات برنامه‌ریزی‌شده را نمی‌توان مستقیماً ویرایش کرد.", 409);
    }

    const startsAt = data.startsAt ?? slot.startsAt;
    const endsAt = data.endsAt ?? slot.endsAt;
    this.assertRange(startsAt, endsAt);

    const nextStatus = data.status ?? slot.status;

    const jobConflict = await this.findBusyOverlap(
      profile.id,
      startsAt,
      endsAt,
      slotId,
      ["HELD", "BOOKED"],
    );
    if (jobConflict) {
      throw new AppError(
        "این بازه با کار برنامه‌ریزی‌شده هم‌پوشانی دارد و قابل تغییر نیست.",
        409,
      );
    }

    if (nextStatus === "FREE" || nextStatus === "BLOCKED") {
      if (nextStatus === "FREE") {
        await this.carveOutagesForWindow(profile.id, startsAt, endsAt);
      }
      await this.replaceEditableCapacity(profile.id, startsAt, endsAt, slotId);
    }

    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({
        startsAt,
        endsAt,
        status: nextStatus,
        deletedAt: null,
        outageId: null,
        note: data.note !== undefined ? data.note?.trim() || null : slot.note,
      })
      .where(eq(serviceAvailabilitySlots.id, slotId));

    return this.getOwnedSlot(profile.id, slotId);
  }

  async removeSlot(userId: number, slotId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const slot = await this.requireOwnedSlot(profile.id, slotId);
    if (slot.status === "HELD") {
      throw new AppError("اسلات رزرو موقت را نمی‌توان حذف کرد.", 409);
    }
    // Job-linked soft-schedule must be changed via the job flow; manual BOOKED is removable.
    if (slot.status === "BOOKED" && slot.bookedByRequestId != null) {
      throw new AppError("اسلات برنامه‌ریزی‌شده از روی کار را نمی‌توان حذف کرد.", 409);
    }
    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({ deletedAt: new Date() })
      .where(eq(serviceAvailabilitySlots.id, slotId));
    return { id: slotId, deleted: true };
  }

  /* ─── Bid / accept helpers ─────────────────────────────────────────────── */

  /**
   * Window must not overlap hard occupancy.
   * Bids: BOOKED/BLOCKED only (request + other bids are suggestions).
   * Accept: also HELD so two accepts can't collide.
   */
  async assertWindowNotBusy(
    serviceProfileId: number,
    from: Date,
    to: Date,
    excludeSlotId: number | null = null,
    statuses: readonly string[] = ["BOOKED", "BLOCKED"],
  ) {
    this.assertRange(from, to);
    const conflict = await this.findBusyOverlap(
      serviceProfileId,
      from,
      to,
      excludeSlotId,
      statuses,
    );
      if (conflict) {
      throw new AppError(
        statuses.includes("BOOKED")
          ? "این نوبت با کار پذیرفته‌شده یا بازه مسدود هم‌پوشانی دارد. نوبت دیگری در همان روز (مثلاً بعدازظهر) ممکن است آزاد باشد."
          : "این بازه روی روزهای عدم‌دسترسی خدمات‌دهنده است — روز دیگری انتخاب کنید.",
        409,
      );
    }
  }

  /** Release a legacy soft HOLD (bids no longer create them). */
  async releaseHoldForQuote(quoteId: number) {
    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({ deletedAt: new Date(), heldByQuoteId: null })
      .where(
        and(
          eq(serviceAvailabilitySlots.heldByQuoteId, quoteId),
          eq(serviceAvailabilitySlots.status, "HELD"),
          isNull(serviceAvailabilitySlots.deletedAt),
        ),
      );
  }

  /**
   * Phase 1: soft-schedule the accepted quote window on the provider calendar.
   * Interval overlap only — multi-job same day is allowed.
   * Returns null when the quote has no proposed window (e.g. LAB price-only bids).
   *
   * Phase 3 extension: paid reserve / بیعانه — introduce unpaid HOLD with TTL,
   * then convert to BOOKED after wallet payment (mirror SupplyContractService).
   */
  async bookHeldSlotForAccept(input: {
    serviceProfileId: number;
    quoteId: number;
    requestId: number;
    from: Date | null;
    to: Date | null;
    availabilitySlotId: number | null;
  }): Promise<number | null> {
    if (input.from == null || input.to == null) {
      return null;
    }

    let slotId = input.availabilitySlotId;
    if (slotId != null) {
      const [held] = await this.db.instance
        .select()
        .from(serviceAvailabilitySlots)
        .where(
          and(
            eq(serviceAvailabilitySlots.id, slotId),
            eq(serviceAvailabilitySlots.serviceProfileId, input.serviceProfileId),
            eq(serviceAvailabilitySlots.status, "HELD"),
            eq(serviceAvailabilitySlots.heldByQuoteId, input.quoteId),
            isNull(serviceAvailabilitySlots.deletedAt),
          ),
        )
        .limit(1);
      if (!held) slotId = null;
    }

    if (slotId == null) {
      // Accept creates the real calendar reservation (request/bid were suggestions only).
      // Interval overlap only — other non-overlapping jobs the same day are allowed.
      await this.assertWindowNotBusy(
        input.serviceProfileId,
        input.from,
        input.to,
        null,
        ["HELD", "BOOKED", "BLOCKED"],
      );
      // Carve FREE/BLOCKED capacity around this exact job so other day-parts stay open.
      await this.replaceEditableCapacity(
        input.serviceProfileId,
        input.from,
        input.to,
      );
      const [inserted] = await this.db.instance
        .insert(serviceAvailabilitySlots)
        .values({
          serviceProfileId: input.serviceProfileId,
          startsAt: input.from,
          endsAt: input.to,
          status: "BOOKED",
          bookedByRequestId: input.requestId,
          heldByQuoteId: input.quoteId,
        })
        .$returningId();
      return inserted.id;
    }

    // Re-check no other busy overlap except this hold.
    const conflict = await this.findBusyOverlap(input.serviceProfileId, input.from, input.to, slotId);
    if (conflict) {
      throw new AppError("اسلات دیگر قبل از پذیرش اشغال شده است.", 409);
    }

    await this.replaceEditableCapacity(
      input.serviceProfileId,
      input.from,
      input.to,
      slotId,
    );

    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({
        status: "BOOKED",
        bookedByRequestId: input.requestId,
        startsAt: input.from,
        endsAt: input.to,
      })
      .where(eq(serviceAvailabilitySlots.id, slotId));

    return slotId;
  }

  async releaseBookedForRequest(requestId: number) {
    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(serviceAvailabilitySlots.bookedByRequestId, requestId),
          eq(serviceAvailabilitySlots.status, "BOOKED"),
          isNull(serviceAvailabilitySlots.deletedAt),
        ),
      );
  }

  /* ─── Equipment outages ────────────────────────────────────────────────── */

  async listOutagesMine(userId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const rows = await this.db.instance
      .select()
      .from(serviceEquipmentOutages)
      .where(
        and(
          eq(serviceEquipmentOutages.serviceProfileId, profile.id),
          isNull(serviceEquipmentOutages.deletedAt),
        ),
      )
      .orderBy(asc(serviceEquipmentOutages.startsAt))
      .limit(100);
    return { data: rows.map((row) => this.serializeOutage(row)) };
  }

  async declareOutage(userId: number, data: CreateEquipmentOutageSchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    this.assertRange(data.startsAt, data.endsAt);

    // Cannot declare outage over an active job — mid-job interrupt is out of MVP.
    const inProgressConflict = await this.findBusyOverlap(
      profile.id,
      data.startsAt,
      data.endsAt,
      null,
      ["BOOKED"],
    );
    if (inProgressConflict?.bookedByRequestId != null) {
      const [activeJob] = await this.db.instance
        .select({ id: serviceRequests.id, status: serviceRequests.status })
        .from(serviceRequests)
        .where(
          and(
            eq(serviceRequests.id, inProgressConflict.bookedByRequestId),
            eq(serviceRequests.status, "IN_PROGRESS"),
            isNull(serviceRequests.deletedAt),
          ),
        )
        .limit(1);
      if (activeJob) {
        throw new AppError(
          "این بازه با کار در حال انجام هم‌پوشانی دارد؛ ابتدا کار را تمام یا لغو کنید.",
          409,
        );
      }
    }

    // Accepted jobs in this window → DELAYED + free their BOOKED occupancy first.
    const delayed = await this.delayAcceptedJobsOverlapping(
      profile.id,
      data.startsAt,
      data.endsAt,
      data.reason?.trim() || null,
    );

    // Independent cleanups: legacy holds, prior outages (outage-linked slots),
    // and editable capacity (non-outage FREE/BLOCKED) touch disjoint rows.
    await Promise.all([
      this.releaseHoldsOverlapping(profile.id, data.startsAt, data.endsAt),
      this.carveOutagesForWindow(profile.id, data.startsAt, data.endsAt),
      this.replaceEditableCapacity(profile.id, data.startsAt, data.endsAt),
    ]);

    const [inserted] = await this.db.instance
      .insert(serviceEquipmentOutages)
      .values({
        serviceProfileId: profile.id,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        status: "ACTIVE",
        reason: data.reason?.trim() || null,
      })
      .$returningId();

    // Occupancy block so new bids cannot use this window.
    await this.db.instance.insert(serviceAvailabilitySlots).values({
      serviceProfileId: profile.id,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      status: "BLOCKED",
      outageId: inserted.id,
      note: data.reason?.trim() || "خرابی / عدم دسترسی",
    });

    return {
      ...(await this.getOwnedOutage(profile.id, inserted.id)),
      delayedJobIds: delayed.map((job) => job.id),
      delayedJobs: delayed,
    };
  }

  async resolveOutage(userId: number, outageId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const outage = await this.requireOwnedOutage(profile.id, outageId);
    if (outage.status !== "ACTIVE") {
      throw new AppError("این اعلام خرابی دیگر فعال نیست.", 409);
    }

    await this.db.instance
      .update(serviceEquipmentOutages)
      .set({ status: "RESOLVED" })
      .where(eq(serviceEquipmentOutages.id, outageId));

    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(serviceAvailabilitySlots.outageId, outageId),
          eq(serviceAvailabilitySlots.status, "BLOCKED"),
          isNull(serviceAvailabilitySlots.deletedAt),
        ),
      );

    return this.getOwnedOutage(profile.id, outageId);
  }

  /**
   * Provider proposes a new free window for a DELAYED job; farmer must confirm separately.
   * Stores proposal on specialtyJson.rescheduleProposal (delayNote stays the outage reason).
   */
  async proposeReschedule(userId: number, requestId: number, from: Date, to: Date) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const [request] = await this.db.instance
      .select()
      .from(serviceRequests)
      .where(and(eq(serviceRequests.id, requestId), isNull(serviceRequests.deletedAt)))
      .limit(1);
    if (!request) throw new AppError("درخواست یافت نشد.", 404);
    const assignedId =
      request.acceptedServiceProfileId ?? request.targetServiceProfileId;
    if (assignedId !== profile.id) throw new AppError("دسترسی مجاز نیست.", 403);
    if (request.status !== "DELAYED") {
      throw new AppError("فقط کار تأخیریافته قابل پیشنهاد زمان جدید است.", 409);
    }

    // Proposal only — farmer must confirm before it books the calendar.
    await this.assertWindowNotBusy(profile.id, from, to);

    await this.db.instance
      .update(serviceRequests)
      .set({
        specialtyJson: withRescheduleProposal(request.specialtyJson, from, to),
        providerUnread: false,
        requesterUnread: true,
      })
      .where(eq(serviceRequests.id, requestId));

    await this.db.instance.insert(serviceJobEvents).values({
      requestId,
      quoteId: request.acceptedQuoteId,
      actorUserId: userId,
      fromStatus: "DELAYED",
      toStatus: "DELAYED",
      note: "Provider proposed reschedule",
      metadata: { proposedFrom: from.toISOString(), proposedTo: to.toISOString() },
    });

    await notificationServiceInstance.createForUser(request.requesterUserId, {
      type: "SERVICE_JOB",
      title: "زمان جدید برای کار خدمات",
      message: `برای «${request.title}» زمان جایگزین پیشنهاد شد.`,
      actionUrl: `/services/jobs/${requestId}`,
      metadata: { requestId },
    });

    return { requestId, proposedFrom: from, proposedTo: to };
  }

  async confirmReschedule(
    userId: number,
    requestId: number,
    _from?: Date | null,
    _to?: Date | null,
  ) {
    const [request] = await this.db.instance
      .select()
      .from(serviceRequests)
      .where(and(eq(serviceRequests.id, requestId), isNull(serviceRequests.deletedAt)))
      .limit(1);
    if (!request) throw new AppError("درخواست یافت نشد.", 404);
    if (request.requesterUserId !== userId) throw new AppError("دسترسی مجاز نیست.", 403);
    if (request.status !== "DELAYED") {
      throw new AppError("این کار در حالت تأخیر نیست.", 409);
    }
    if (request.targetServiceProfileId == null || request.acceptedQuoteId == null) {
      throw new AppError("اطلاعات پیمانکار برای زمان‌بندی ناقص است.", 409);
    }

    const stored = readRescheduleProposal(request.specialtyJson, request.delayNote);
    if (stored == null) {
      throw new AppError("هنوز زمان جایگزینی از طرف خدمات‌دهنده پیشنهاد نشده است.", 409);
    }
    // Farmer confirms the stored proposal only (ignore alternate client dates).
    const nextFrom = stored.from;
    const nextTo = stored.to;

    await this.releaseBookedForRequest(requestId);
    const slotId = await this.bookHeldSlotForAccept({
      serviceProfileId: request.targetServiceProfileId,
      quoteId: request.acceptedQuoteId,
      requestId,
      from: nextFrom,
      to: nextTo,
      availabilitySlotId: null,
    });

    await this.db.instance
      .update(serviceQuotes)
      .set({
        proposedWindowFrom: nextFrom,
        proposedWindowTo: nextTo,
        availabilitySlotId: slotId,
      })
      .where(eq(serviceQuotes.id, request.acceptedQuoteId));

    await this.db.instance
      .update(serviceRequests)
      .set({
        status: "ACCEPTED",
        bookedSlotId: slotId,
        delayedAt: null,
        delayNote: null,
        specialtyJson: withoutRescheduleProposal(request.specialtyJson),
        providerUnread: true,
      })
      .where(eq(serviceRequests.id, requestId));

    await this.db.instance.insert(serviceJobEvents).values({
      requestId,
      quoteId: request.acceptedQuoteId,
      actorUserId: userId,
      fromStatus: "DELAYED",
      toStatus: "ACCEPTED",
      note: "Farmer confirmed reschedule",
      metadata: { from: nextFrom.toISOString(), to: nextTo.toISOString(), slotId },
    });

    const [owner] = await this.db.instance
      .select({ ownerUserId: serviceProfiles.ownerUserId })
      .from(serviceProfiles)
      .where(eq(serviceProfiles.id, request.targetServiceProfileId))
      .limit(1);
    if (owner) {
      await notificationServiceInstance.createForUser(owner.ownerUserId, {
        type: "SERVICE_JOB",
        title: "زمان جدید کار تأیید شد",
        message: `کشاورز زمان جدید «${request.title}» را تأیید کرد.`,
        actionUrl: `/services/jobs/${requestId}`,
        metadata: { requestId },
      });
    }

    return { requestId, status: "ACCEPTED" as const, bookedSlotId: slotId };
  }

  /* ─── Internals ────────────────────────────────────────────────────────── */

  private async delayAcceptedJobsOverlapping(
    serviceProfileId: number,
    from: Date,
    to: Date,
    reason: string | null,
  ) {
    const accepted = await this.db.instance
      .select({
        id: serviceRequests.id,
        title: serviceRequests.title,
        requesterUserId: serviceRequests.requesterUserId,
        acceptedQuoteId: serviceRequests.acceptedQuoteId,
        bookedSlotId: serviceRequests.bookedSlotId,
        proposedFrom: serviceQuotes.proposedWindowFrom,
        proposedTo: serviceQuotes.proposedWindowTo,
        slotFrom: serviceAvailabilitySlots.startsAt,
        slotTo: serviceAvailabilitySlots.endsAt,
      })
      .from(serviceRequests)
      .leftJoin(serviceQuotes, eq(serviceQuotes.id, serviceRequests.acceptedQuoteId))
      .leftJoin(
        serviceAvailabilitySlots,
        eq(serviceAvailabilitySlots.id, serviceRequests.bookedSlotId),
      )
      .where(
        and(
          or(
            eq(serviceRequests.targetServiceProfileId, serviceProfileId),
            eq(serviceRequests.acceptedServiceProfileId, serviceProfileId),
          ),
          eq(serviceRequests.status, "ACCEPTED"),
          isNull(serviceRequests.deletedAt),
          // Coarse overlap prefilter; exact check runs in memory below.
          or(
            and(
              lt(serviceAvailabilitySlots.startsAt, to),
              gt(serviceAvailabilitySlots.endsAt, from),
            ),
            and(
              lt(serviceQuotes.proposedWindowFrom, to),
              gt(serviceQuotes.proposedWindowTo, from),
            ),
          ),
        ),
      );

    const overlapping = accepted.filter((job) => {
      const jobFrom = job.slotFrom ?? job.proposedFrom;
      const jobTo = job.slotTo ?? job.proposedTo;
      return (
        jobFrom != null && jobTo != null && rangesOverlap(jobFrom, jobTo, from, to)
      );
    });
    if (overlapping.length === 0) return [];

    const delayedAt = new Date();
    await Promise.all(
      overlapping.map(async (job) => {
        await this.releaseBookedForRequest(job.id);
        await Promise.all([
          this.db.instance
            .update(serviceRequests)
            .set({
              status: "DELAYED",
              delayedAt,
              delayNote: reason,
              bookedSlotId: null,
              requesterUnread: true,
            })
            .where(eq(serviceRequests.id, job.id)),
          this.db.instance.insert(serviceJobEvents).values({
            requestId: job.id,
            quoteId: job.acceptedQuoteId,
            actorUserId: null,
            fromStatus: "ACCEPTED",
            toStatus: "DELAYED",
            note: reason ?? "Equipment outage",
          }),
          notificationServiceInstance.createForUser(job.requesterUserId, {
            type: "SERVICE_JOB",
            title: "تأخیر در کار خدمات",
            message: `کار «${job.title}» به‌خاطر مشکل تجهیزات به تعویق افتاد.`,
            actionUrl: `/services/jobs/${job.id}`,
            metadata: { requestId: job.id },
          }),
        ]);
      }),
    );

    return overlapping.map((job) => ({ id: job.id, title: job.title }));
  }

  /** Drop soft HOLDs that sit inside an outage / free-paint window. */
  private async releaseHoldsOverlapping(
    serviceProfileId: number,
    from: Date,
    to: Date,
  ) {
    const holds = await this.db.instance
      .select({
        id: serviceAvailabilitySlots.id,
        heldByQuoteId: serviceAvailabilitySlots.heldByQuoteId,
      })
      .from(serviceAvailabilitySlots)
      .where(
        and(
          eq(serviceAvailabilitySlots.serviceProfileId, serviceProfileId),
          eq(serviceAvailabilitySlots.status, "HELD"),
          isNull(serviceAvailabilitySlots.deletedAt),
          lt(serviceAvailabilitySlots.startsAt, to),
          gt(serviceAvailabilitySlots.endsAt, from),
        ),
      );

    if (holds.length === 0) return;

    const orphanIds = holds
      .filter((hold) => hold.heldByQuoteId == null)
      .map((hold) => hold.id);
    if (orphanIds.length > 0) {
      await this.db.instance
        .update(serviceAvailabilitySlots)
        .set({ deletedAt: new Date() })
        .where(inArray(serviceAvailabilitySlots.id, orphanIds));
    }

    const quoteIds = holds
      .map((hold) => hold.heldByQuoteId)
      .filter((id): id is number => id != null);
    if (quoteIds.length === 0) return;

    const quoteRows = await this.db.instance
      .select({ id: serviceQuotes.id, requestId: serviceQuotes.requestId })
      .from(serviceQuotes)
      .where(inArray(serviceQuotes.id, quoteIds));

    await Promise.all([
      this.db.instance
        .update(serviceAvailabilitySlots)
        .set({ deletedAt: new Date(), heldByQuoteId: null })
        .where(
          and(
            inArray(serviceAvailabilitySlots.heldByQuoteId, quoteIds),
            eq(serviceAvailabilitySlots.status, "HELD"),
            isNull(serviceAvailabilitySlots.deletedAt),
          ),
        ),
      this.db.instance
        .update(serviceQuotes)
        .set({
          status: "WITHDRAWN",
          withdrawnAt: new Date(),
          availabilitySlotId: null,
        })
        .where(
          and(
            inArray(serviceQuotes.id, quoteIds),
            eq(serviceQuotes.status, "PENDING"),
            isNull(serviceQuotes.deletedAt),
          ),
        ),
    ]);

    const requestIds = [
      ...new Set(
        quoteRows
          .map((row) => row.requestId)
          .filter((id): id is number => id != null),
      ),
    ];
    await Promise.all(
      requestIds.map((requestId) => this.syncOpenRequestQuoteCount(requestId)),
    );
  }

  /** Recount PENDING quotes and drop an OPEN/QUOTED request back to OPEN when empty. */
  private async syncOpenRequestQuoteCount(requestId: number) {
    const [{ pending = 0 } = {}] = await this.db.instance
      .select({ pending: count() })
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      );
    await this.db.instance
      .update(serviceRequests)
      .set({
        quoteCount: Number(pending) || 0,
        status: Number(pending) > 0 ? "QUOTED" : "OPEN",
      })
      .where(
        and(
          eq(serviceRequests.id, requestId),
          inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
        ),
      );
  }

  private async findBusyOverlap(
    serviceProfileId: number,
    from: Date,
    to: Date,
    excludeSlotId: number | null,
    statuses: readonly string[] = BUSY_STATUSES,
  ) {
    const statusFilters = statuses.map((s) =>
      eq(serviceAvailabilitySlots.status, s as SlotRow["status"]),
    );
    const [row] = await this.db.instance
      .select()
      .from(serviceAvailabilitySlots)
      .where(
        and(
          eq(serviceAvailabilitySlots.serviceProfileId, serviceProfileId),
          isNull(serviceAvailabilitySlots.deletedAt),
          or(...statusFilters),
          // overlap: start < to AND end > from
          lt(serviceAvailabilitySlots.startsAt, to),
          gt(serviceAvailabilitySlots.endsAt, from),
          excludeSlotId != null ? ne(serviceAvailabilitySlots.id, excludeSlotId) : undefined,
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /**
   * Soft-delete overlapping FREE / manual BLOCKED / manual BOOKED slots and
   * re-insert left/right remnants so painting a single day does not wipe a
   * multi-day range. Skips outage-linked BLOCKED and job-linked BOOKED.
   */
  private async replaceEditableCapacity(
    serviceProfileId: number,
    from: Date,
    to: Date,
    excludeSlotId: number | null = null,
  ) {
    const rows = await this.db.instance
      .select()
      .from(serviceAvailabilitySlots)
      .where(
        and(
          eq(serviceAvailabilitySlots.serviceProfileId, serviceProfileId),
          isNull(serviceAvailabilitySlots.deletedAt),
          isNull(serviceAvailabilitySlots.outageId),
          or(
            eq(serviceAvailabilitySlots.status, "FREE"),
            eq(serviceAvailabilitySlots.status, "BLOCKED"),
            and(
              eq(serviceAvailabilitySlots.status, "BOOKED"),
              isNull(serviceAvailabilitySlots.bookedByRequestId),
            ),
          ),
          lt(serviceAvailabilitySlots.startsAt, to),
          gt(serviceAvailabilitySlots.endsAt, from),
          excludeSlotId != null ? ne(serviceAvailabilitySlots.id, excludeSlotId) : undefined,
        ),
      );

    if (rows.length === 0) return;

    const remnants = rows.flatMap((row) => {
      const parts: Array<typeof serviceAvailabilitySlots.$inferInsert> = [];
      if (row.startsAt.getTime() < from.getTime()) {
        parts.push({
          serviceProfileId,
          startsAt: row.startsAt,
          endsAt: from,
          status: row.status,
          note: row.note,
        });
      }
      if (row.endsAt.getTime() > to.getTime()) {
        parts.push({
          serviceProfileId,
          startsAt: to,
          endsAt: row.endsAt,
          status: row.status,
          note: row.note,
        });
      }
      return parts;
    });

    await this.db.instance
      .update(serviceAvailabilitySlots)
      .set({ deletedAt: new Date() })
      .where(
        inArray(
          serviceAvailabilitySlots.id,
          rows.map((row) => row.id),
        ),
      );

    if (remnants.length > 0) {
      await this.db.instance.insert(serviceAvailabilitySlots).values(remnants);
    }
  }

  /**
   * Resolve overlapping ACTIVE outages inside [from, to) and keep left/right
   * remnants as new ACTIVE outages (+ BLOCKED occupancy).
   */
  private async carveOutagesForWindow(serviceProfileId: number, from: Date, to: Date) {
    const rows = await this.db.instance
      .select()
      .from(serviceEquipmentOutages)
      .where(
        and(
          eq(serviceEquipmentOutages.serviceProfileId, serviceProfileId),
          eq(serviceEquipmentOutages.status, "ACTIVE"),
          isNull(serviceEquipmentOutages.deletedAt),
          lt(serviceEquipmentOutages.startsAt, to),
          gt(serviceEquipmentOutages.endsAt, from),
        ),
      );

    if (rows.length === 0) return;

    const ids = rows.map((row) => row.id);
    await Promise.all([
      this.db.instance
        .update(serviceEquipmentOutages)
        .set({ status: "RESOLVED" })
        .where(inArray(serviceEquipmentOutages.id, ids)),
      this.db.instance
        .update(serviceAvailabilitySlots)
        .set({ deletedAt: new Date() })
        .where(
          and(
            inArray(serviceAvailabilitySlots.outageId, ids),
            eq(serviceAvailabilitySlots.status, "BLOCKED"),
            isNull(serviceAvailabilitySlots.deletedAt),
          ),
        ),
    ]);

    await Promise.all(
      rows.flatMap((outage) => {
        const tasks: Array<Promise<unknown>> = [];
        if (outage.startsAt.getTime() < from.getTime()) {
          tasks.push(
            this.insertOutageWithBlock(serviceProfileId, outage.startsAt, from, outage.reason),
          );
        }
        if (outage.endsAt.getTime() > to.getTime()) {
          tasks.push(
            this.insertOutageWithBlock(serviceProfileId, to, outage.endsAt, outage.reason),
          );
        }
        return tasks;
      }),
    );
  }

  private async insertOutageWithBlock(
    serviceProfileId: number,
    startsAt: Date,
    endsAt: Date,
    reason: string | null,
  ) {
    if (endsAt.getTime() <= startsAt.getTime()) return;
    const [inserted] = await this.db.instance
      .insert(serviceEquipmentOutages)
      .values({
        serviceProfileId,
        startsAt,
        endsAt,
        status: "ACTIVE",
        reason,
      })
      .$returningId();

    await this.db.instance.insert(serviceAvailabilitySlots).values({
      serviceProfileId,
      startsAt,
      endsAt,
      status: "BLOCKED",
      outageId: inserted.id,
      note: reason || "خرابی / عدم دسترسی",
    });
  }

  private assertRange(from: Date, to: Date) {
    if (!(from instanceof Date) || !(to instanceof Date) || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new AppError("بازه زمانی نامعتبر است.", 400);
    }
    if (to.getTime() <= from.getTime()) {
      throw new AppError("پایان بازه باید بعد از شروع باشد.", 400);
    }
    const minMs = 15 * 60 * 1000;
    if (to.getTime() - from.getTime() < minMs) {
      throw new AppError("حداقل مدت اسلات ۱۵ دقیقه است.", 400);
    }
  }

  private async requireOwnedSlot(serviceProfileId: number, slotId: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceAvailabilitySlots)
      .where(
        and(
          eq(serviceAvailabilitySlots.id, slotId),
          eq(serviceAvailabilitySlots.serviceProfileId, serviceProfileId),
          isNull(serviceAvailabilitySlots.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("اسلات یافت نشد.", 404);
    return row;
  }

  private async getOwnedSlot(serviceProfileId: number, slotId: number) {
    return this.serializeSlot(await this.requireOwnedSlot(serviceProfileId, slotId));
  }

  private async requireOwnedOutage(serviceProfileId: number, outageId: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceEquipmentOutages)
      .where(
        and(
          eq(serviceEquipmentOutages.id, outageId),
          eq(serviceEquipmentOutages.serviceProfileId, serviceProfileId),
          isNull(serviceEquipmentOutages.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("اعلام خرابی یافت نشد.", 404);
    return row;
  }

  private async getOwnedOutage(serviceProfileId: number, outageId: number) {
    return this.serializeOutage(await this.requireOwnedOutage(serviceProfileId, outageId));
  }

  private async loadSlotJobSummaries(requestIds: number[]) {
    const uniqueIds = [...new Set(requestIds)];
    const map = new Map<number, SlotJobSummary>();
    if (uniqueIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        id: serviceRequests.id,
        title: serviceRequests.title,
        status: serviceRequests.status,
        category: serviceRequests.category,
        jobLatitude: serviceRequests.jobLatitude,
        jobLongitude: serviceRequests.jobLongitude,
        specialtyJson: serviceRequests.specialtyJson,
        delayNote: serviceRequests.delayNote,
      })
      .from(serviceRequests)
      .where(
        and(inArray(serviceRequests.id, uniqueIds), isNull(serviceRequests.deletedAt)),
      );

    let conversationMap = new Map<number, string>();
    try {
      conversationMap =
        await conversationServiceInstance.findSupplyConversationPublicIds(
          "SERVICE_REQUEST",
          uniqueIds,
        );
    } catch {
      conversationMap = new Map();
    }

    for (const row of rows) {
      const proposal = readRescheduleProposal(row.specialtyJson, row.delayNote);
      map.set(row.id, {
        id: row.id,
        title: row.title,
        status: row.status,
        category: row.category,
        jobLatitude:
          row.jobLatitude != null ? String(row.jobLatitude) : null,
        jobLongitude:
          row.jobLongitude != null ? String(row.jobLongitude) : null,
        conversationPublicId: conversationMap.get(row.id) ?? null,
        proposedRescheduleFrom: proposal?.from ?? null,
        proposedRescheduleTo: proposal?.to ?? null,
        delayNote: isLegacyIsoDelayNote(row.delayNote) ? null : row.delayNote,
      });
    }
    return map;
  }

  private serializeSlot(row: SlotRow, job: SlotJobSummary | null = null) {
    return {
      id: row.id,
      serviceProfileId: row.serviceProfileId,
      startsAt: row.startsAt instanceof Date ? row.startsAt.toISOString() : String(row.startsAt),
      endsAt: row.endsAt instanceof Date ? row.endsAt.toISOString() : String(row.endsAt),
      status: row.status,
      heldByQuoteId: row.heldByQuoteId,
      bookedByRequestId: row.bookedByRequestId,
      outageId: row.outageId,
      note: row.note,
      job,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private serializeOutage(row: OutageRow) {
    return {
      id: row.id,
      serviceProfileId: row.serviceProfileId,
      startsAt: row.startsAt instanceof Date ? row.startsAt.toISOString() : String(row.startsAt),
      endsAt: row.endsAt instanceof Date ? row.endsAt.toISOString() : String(row.endsAt),
      status: row.status,
      reason: row.reason,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

function rangesOverlap(aFrom: Date, aTo: Date, bFrom: Date, bTo: Date) {
  return aFrom.getTime() < bTo.getTime() && aTo.getTime() > bFrom.getTime();
}

export const serviceCalendarServiceInstance = new ServiceCalendarService(dbServiceInstance);
