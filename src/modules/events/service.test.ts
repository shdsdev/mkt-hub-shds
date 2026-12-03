import { afterAll, beforeEach, describe, it, expect, vi } from "vitest";

const {
  insertMock,
  updateMock,
  deleteMock,
  selectMock,
  transactionMock,
  txExecuteMock,
  txSelectMock,
  txInsertMock,
  txUpdateMock,
  txDeleteMock,
  dnsLookupMock,
} = vi.hoisted(() => ({
  insertMock: vi.fn(),
  updateMock: vi.fn(),
  deleteMock: vi.fn(),
  selectMock: vi.fn(),
  transactionMock: vi.fn(),
  txExecuteMock: vi.fn(),
  txSelectMock: vi.fn(),
  txInsertMock: vi.fn(),
  txUpdateMock: vi.fn(),
  txDeleteMock: vi.fn(),
  dnsLookupMock: vi.fn(),
}));

vi.mock("@/db/client", () => ({
  db: {
    insert: insertMock,
    update: updateMock,
    delete: deleteMock,
    select: selectMock,
    transaction: transactionMock,
  },
}));

// SSRF-safety check (setEventWebhookUrl/notifyEventWebhook) resolves the hostname via DNS before
// allowing a fetch to it — mocked here to a public IP by default so existing "https://example.com"
// fixtures stay safe; individual tests override this to exercise the rejection paths.
vi.mock("node:dns/promises", () => ({ lookup: dnsLookupMock }));

// Avoids pulling the real `@/modules/users` barrel into this unit test — that barrel re-exports
// `management.ts`, which imports `src/lib/supabase/admin.ts` (`import "server-only"`), a package
// not resolvable under Vitest's plain Node environment (pre-existing repo condition, unrelated to
// this PR). Production code still imports the real barrel (ARCHITECTURE.md I-4).
vi.mock("@/modules/users", () => ({
  isAdmin: (profile: { role: string }) => profile.role === "ADMIN",
}));

import { and, eq, inArray } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { events, eventRegistrations, eventAttendees, eventBenefits, eventBenefitRedemptions } from "./db";
import {
  CROCKFORD_BASE32_ALPHABET,
  generateBackupCode,
  generateOpaqueToken,
  normalizeEmail,
  createEvent,
  updateEvent,
  setEventStatus,
  archiveEvent,
  restoreEvent,
  deleteEvent,
  listEvents,
  listAccessibleEvents,
  getEvent,
  getPublishedEventBySlug,
  getPublishedEventBySlugPublic,
  getRegistrationByCancelToken,
  registerForEvent,
  cancelRegistrationByToken,
  isReminderDue,
  listDueReminderAttendees,
  checkInAttendee,
  confirmAttendeeCheckIn,
  recordEventVisit,
  listRegistrations,
  getEventDashboardData,
  getEventInsights,
  addAttendeeToRegistration,
  updatePrimaryAttendee,
  transferPrimaryAttendee,
  setEventWebhookUrl,
  regenerateEventWebhookSecret,
  notifyEventWebhook,
  deleteUnapprovedRegistration,
  updateRegistrationReviewStatus,
  validateBenefitInput,
  listEventBenefits,
  listEventBenefitRedemptions,
  saveEventBenefit,
  saveEventBenefitsConfiguration,
  deactivateEventBenefit,
  lookupBenefitRedemption,
  redeemBenefit,
  annulBenefitRedemption,
} from "./service";
import { authUsers } from "@/db/auth-schema-ref";

// Chainable mock builders matching the project's established pattern
// (src/modules/users/management.test.ts `query()` helper).
function insertChain(rows: unknown[]) {
  const chain = { values: vi.fn(), returning: vi.fn() };
  chain.values.mockReturnValue(chain);
  chain.returning.mockResolvedValue(rows);
  return chain;
}

function updateChain(rows: unknown[]) {
  const chain = { set: vi.fn(), where: vi.fn(), returning: vi.fn() };
  chain.set.mockReturnValue(chain);
  chain.where.mockReturnValue(chain);
  chain.returning.mockResolvedValue(rows);
  return chain;
}

function selectChain<T>(rows: T[]) {
  const chain = {
    from: vi.fn(),
    innerJoin: vi.fn(),
    leftJoin: vi.fn(),
    where: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    then: (resolve: (value: T[]) => unknown) => Promise.resolve(rows).then(resolve),
  };
  chain.from.mockReturnValue(chain);
  chain.innerJoin.mockReturnValue(chain);
  chain.leftJoin.mockReturnValue(chain);
  chain.where.mockReturnValue(chain);
  chain.orderBy.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
}

const baseEvent = {
  id: "event-1",
  organizationId: "org-1",
  name: "Launch Day",
  slug: "launch-day",
  status: "draft" as const,
  description: null,
  location: null,
  startsAt: new Date("2026-11-01T18:00:00Z"),
  endsAt: null,
  capacity: null,
  reminderOffsetMinutes: null,
  collectCompany: false,
  collectJobTitle: false,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmTerm: null,
  utmContent: null,
  utmId: null,
  createdAt: new Date("2026-10-01T00:00:00Z"),
  updatedAt: new Date("2026-10-01T00:00:00Z"),
};

describe("events service — ADMIN-only authoring (design.md 'event-management')", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("denies event creation for a non-admin and persists no change", async () => {
    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "MARKETING_USER",
      name: "Launch Day",
      slug: "launch-day",
      startsAt: new Date("2026-11-01T18:00:00Z"),
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("creates an event for ADMIN with status defaulting through the schema", async () => {
    const chain = insertChain([baseEvent]);
    insertMock.mockReturnValue(chain);

    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "ADMIN",
      name: "Launch Day",
      slug: "launch-day",
      startsAt: new Date("2026-11-01T18:00:00Z"),
      capacity: null,
    });

    expect(result).toEqual({ ok: true, event: baseEvent });
    expect(insertMock).toHaveBeenCalledOnce();
    expect(chain.values).toHaveBeenCalledWith(expect.objectContaining({ reminderOffsetMinutes: 2880 }));
  });

  it("denies event edits for a non-admin and persists no change", async () => {
    const result = await updateEvent({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "VIEWER",
      changes: { name: "Renamed" },
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("updates an event for ADMIN", async () => {
    const updated = { ...baseEvent, name: "Renamed" };
    updateMock.mockReturnValue(updateChain([updated]));

    const result = await updateEvent({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      changes: { name: "Renamed" },
    });

    expect(result).toEqual({ ok: true, event: updated });
  });

  it("returns not_found when the target event does not belong to the organization", async () => {
    updateMock.mockReturnValue(updateChain([]));

    const result = await updateEvent({
      id: "event-1",
      organizationId: "org-2",
      actorRole: "ADMIN",
      changes: { name: "Renamed" },
    });

    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("denies publish/close transitions for a non-admin", async () => {
    const result = await setEventStatus({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "MARKETING_MANAGER",
      status: "published",
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("publishes a draft event for ADMIN, making it publicly reachable", async () => {
    const published = { ...baseEvent, status: "published" as const };
    updateMock.mockReturnValue(updateChain([published]));

    const result = await setEventStatus({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      status: "published",
    });

    expect(result).toEqual({ ok: true, event: published });
  });

  it("closes a published event for ADMIN", async () => {
    const closed = { ...baseEvent, status: "closed" as const };
    updateMock.mockReturnValue(updateChain([closed]));

    const result = await setEventStatus({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      status: "closed",
    });

    expect(result).toEqual({ ok: true, event: closed });
  });

  it("archives and restores an event for ADMIN", async () => {
    const archived = { ...baseEvent, status: "archived" as const };
    const restored = { ...baseEvent, status: "published" as const };
    updateMock.mockReturnValueOnce(updateChain([archived])).mockReturnValueOnce(updateChain([restored]));

    await expect(archiveEvent({ id: "event-1", organizationId: "org-1", actorRole: "ADMIN" })).resolves.toEqual({ ok: true, event: archived });
    await expect(restoreEvent({ id: "event-1", organizationId: "org-1", actorRole: "ADMIN" })).resolves.toEqual({ ok: true, event: restored });
  });

  it("refuses to delete an event with registrations", async () => {
    selectMock.mockReturnValueOnce(selectChain([baseEvent])).mockReturnValueOnce(selectChain([{ count: 2 }]));

    await expect(deleteEvent({ id: "event-1", organizationId: "org-1", actorRole: "ADMIN" })).resolves.toEqual({ ok: false, reason: "has_registrations" });
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("deletes an organization-owned event without registrations", async () => {
    selectMock.mockReturnValueOnce(selectChain([baseEvent])).mockReturnValueOnce(selectChain([{ count: 0 }]));
    deleteMock.mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });

    await expect(deleteEvent({ id: "event-1", organizationId: "org-1", actorRole: "ADMIN" })).resolves.toEqual({ ok: true });
    expect(deleteMock).toHaveBeenCalledWith(events);
  });

  it("creates an event with the fixed optional-field toggles disabled by default (spec.md 'Fixed Optional Field Catalog')", async () => {
    insertMock.mockReturnValue(insertChain([baseEvent]));

    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "ADMIN",
      name: "Launch Day",
      slug: "launch-day",
      startsAt: new Date("2026-11-01T18:00:00Z"),
    });

    expect(result).toEqual({ ok: true, event: baseEvent });
    if (result.ok) {
      expect(result.event.collectCompany).toBe(false);
      expect(result.event.collectJobTitle).toBe(false);
    }
  });

  it("creates an event enabling the company and job-title optional fields from the fixed catalog", async () => {
    const withToggles = { ...baseEvent, collectCompany: true, collectJobTitle: true };
    const chain = insertChain([withToggles]);
    insertMock.mockReturnValue(chain);

    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "ADMIN",
      name: "Launch Day",
      slug: "launch-day",
      startsAt: new Date("2026-11-01T18:00:00Z"),
      collectCompany: true,
      collectJobTitle: true,
    });

    expect(result).toEqual({ ok: true, event: withToggles });
    // Real assertion that production code passes the toggles through to the insert, not just that
    // the mocked row happens to carry them.
    expect(chain.values).toHaveBeenCalledWith(
      expect.objectContaining({ collectCompany: true, collectJobTitle: true }),
    );
  });

  it("updates an event's optional-field toggles and reads the change back", async () => {
    const updated = { ...baseEvent, collectCompany: true };
    updateMock.mockReturnValue(updateChain([updated]));

    const result = await updateEvent({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      changes: { collectCompany: true },
    });

    expect(result).toEqual({ ok: true, event: updated });
    if (result.ok) expect(result.event.collectCompany).toBe(true);
  });

  it("creates an event with a hero image, agenda, and sponsor logos (landing content model)", async () => {
    const agenda = [{ time: "10:00 AM", title: "Registro" }];
    const sponsorLogos = [{ url: "https://cdn.example.com/sponsor.png", name: "Acme" }];
    const withContent = { ...baseEvent, heroImageUrl: "https://cdn.example.com/hero.jpg", agenda, sponsorLogos };
    const chain = insertChain([withContent]);
    insertMock.mockReturnValue(chain);

    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "ADMIN",
      name: "Launch Day",
      slug: "launch-day",
      startsAt: new Date("2026-11-01T18:00:00Z"),
      heroImageUrl: "https://cdn.example.com/hero.jpg",
      agenda,
      sponsorLogos,
    });

    expect(result).toEqual({ ok: true, event: withContent });
    expect(chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        heroImageUrl: "https://cdn.example.com/hero.jpg",
        agenda,
        sponsorLogos,
      }),
    );
  });

  it("updates an event's agenda and reads the change back", async () => {
    const agenda = [{ time: "9:00 AM", title: "Apertura" }, { time: "11:00 AM", title: "Cierre" }];
    const updated = { ...baseEvent, agenda };
    const chain = updateChain([updated]);
    updateMock.mockReturnValue(chain);

    const result = await updateEvent({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      changes: { agenda },
    });

    expect(result).toEqual({ ok: true, event: updated });
    expect(chain.set).toHaveBeenCalledWith(expect.objectContaining({ agenda }));
  });

  it("accepts a null capacity, meaning unlimited", async () => {
    insertMock.mockReturnValue(insertChain([{ ...baseEvent, capacity: null }]));

    const result = await createEvent({
      organizationId: "org-1",
      actorRole: "ADMIN",
      name: "Unlimited Event",
      slug: "unlimited-event",
      startsAt: new Date("2026-11-01T18:00:00Z"),
      capacity: null,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.event.capacity).toBeNull();
  });
});

describe("events service — read paths", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("lists events scoped to the organization", async () => {
    selectMock.mockReturnValue(selectChain([baseEvent]));

    const result = await listEvents("org-1");
    expect(result).toEqual([baseEvent]);
  });

  it("gets a single event scoped to the organization", async () => {
    selectMock.mockReturnValue(selectChain([baseEvent]));

    const result = await getEvent("event-1", "org-1");
    expect(result).toEqual(baseEvent);
  });

  it("returns undefined when the event is missing or belongs to another organization", async () => {
    selectMock.mockReturnValue(selectChain([]));

    const result = await getEvent("event-1", "org-2");
    expect(result).toBeUndefined();
  });

  it("returns a published event by slug, querying with the exact slug+status+organization predicate", async () => {
    const published = { ...baseEvent, status: "published" as const };
    const chain = selectChain([published]);
    selectMock.mockReturnValue(chain);

    const result = await getPublishedEventBySlug("launch-day", "org-1");

    expect(result).toEqual(published);
    // Pins the actual WHERE predicate to slug + status='published' + organizationId (verify-report
    // C3/W4 remediation). The mock can't execute real SQL, so this asserts the exact `and(eq(...))`
    // condition object the service builds and hands to `.where(...)` — deleting or loosening the
    // `eq(events.status, "published")` clause (or dropping organization scoping) changes that
    // object and fails this assertion even though `.returning`/mocked rows stay unchanged.
    expect(chain.where).toHaveBeenCalledWith(
      and(
        eq(events.slug, "launch-day"),
        eq(events.status, "published"),
        eq(events.organizationId, "org-1"),
      ),
    );
  });

  it("returns undefined for a draft event's slug, since the pinned query filters status=published", async () => {
    // The mock can't evaluate the WHERE clause itself, so the companion test above pins the exact
    // predicate object; this test documents the function's contract on the no-rows branch.
    selectMock.mockReturnValue(selectChain([]));

    const result = await getPublishedEventBySlug("draft-only-event", "org-1");
    expect(result).toBeUndefined();
  });

  it("resolves a published event by slug ALONE (no organization in scope yet — the public route has no session)", async () => {
    const published = { ...baseEvent, status: "published" as const };
    const chain = selectChain([published]);
    selectMock.mockReturnValue(chain);

    const result = await getPublishedEventBySlugPublic("launch-day");

    expect(result).toEqual(published);
    expect(chain.where).toHaveBeenCalledWith(and(eq(events.slug, "launch-day"), eq(events.status, "published")));
  });

  it("returns undefined for a draft event's slug on the public (session-less) lookup", async () => {
    selectMock.mockReturnValue(selectChain([]));

    const result = await getPublishedEventBySlugPublic("draft-only-event");
    expect(result).toBeUndefined();
  });

  it("resolves a registration by its cancel token, for the self-cancel link landing page", async () => {
    const registration = { id: "reg-1", eventId: "event-1", cancelToken: "cancel-token-1", status: "confirmed" };
    const chain = selectChain([registration]);
    selectMock.mockReturnValue(chain);

    const result = await getRegistrationByCancelToken("cancel-token-1");

    expect(result).toEqual(registration);
    expect(chain.where).toHaveBeenCalledWith(eq(eventRegistrations.cancelToken, "cancel-token-1"));
  });

  it("returns undefined for an unknown cancel token", async () => {
    selectMock.mockReturnValue(selectChain([]));

    const result = await getRegistrationByCancelToken("unknown-token");
    expect(result).toBeUndefined();
  });
});

// Generic thenable chain for transaction-scoped mocks (tasks.md 3.3-3.8): awaitable at any point
// in the call chain (`.where()` alone, or further `.returning()`/`.limit()`), since
// registerForEvent/cancelRegistrationByToken await different points depending on the statement.
function txChain<T>(rows: T[]) {
  const chain: Record<string, unknown> = {
    from: vi.fn(),
    innerJoin: vi.fn(),
    where: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    for: vi.fn(),
    values: vi.fn(),
    set: vi.fn(),
    returning: vi.fn(),
    then: (resolve: (value: T[]) => unknown) => Promise.resolve(rows).then(resolve),
  };
  for (const key of ["from", "innerJoin", "where", "orderBy", "limit", "for", "values", "set"]) {
    (chain[key] as ReturnType<typeof vi.fn>).mockReturnValue(chain);
  }
  (chain.returning as ReturnType<typeof vi.fn>).mockResolvedValue(rows);
  return chain;
}

describe("events service — benefit validation and redemption", () => {
  const checkedInAttendee = {
    id: "att-1",
    eventId: "event-1",
    registrationId: "reg-1",
    passToken: "pass-1",
    backupCode: "ABCD2345",
    checkedInAt: new Date("2026-10-23T10:00:00Z"),
    fullName: "Ada Lovelace",
  };
  const checkedInRegistration = {
    id: "reg-1",
    eventId: "event-1",
    status: "checked_in" as const,
  };
  const configuredEvent = {
    ...baseEvent,
    benefitRedemptionScope: "attendee" as const,
    benefitRedemptionStartedAt: null,
  };
  const gift = {
    id: "benefit-1",
    eventId: "event-1",
    kind: "gift" as const,
    name: "Welcome kit",
    percentage: null,
    quantity: 1,
    active: true,
  };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("validates kind-specific fields and stock boundaries", () => {
    expect(validateBenefitInput({ kind: "gift", name: "  ", percentage: null, quantity: 1 })).toEqual({
      ok: false,
      reason: "gift_name_required",
    });
    expect(validateBenefitInput({ kind: "discount", name: null, percentage: 101, quantity: -1 })).toEqual({
      ok: false,
      reason: "invalid_percentage",
    });
    expect(validateBenefitInput({ kind: "discount", percentage: 25, quantity: null })).toEqual({
      ok: true,
      value: { kind: "discount", name: null, percentage: 25, quantity: null },
    });
  });

  it("lists, saves, and deactivates event benefits", async () => {
    const saved = { ...gift, updatedAt: new Date() };
    selectMock.mockReturnValueOnce(selectChain([gift]));
    insertMock.mockReturnValueOnce(insertChain([saved]));
    updateMock.mockReturnValueOnce(updateChain([{ ...saved, active: false }]));

    await expect(listEventBenefits("event-1")).resolves.toEqual([gift]);
    await expect(saveEventBenefit({ eventId: "event-1", kind: "gift", name: "Welcome kit", quantity: 1 })).resolves.toEqual({ ok: true, benefit: saved });
    await expect(deactivateEventBenefit({ eventId: "event-1", benefitId: "benefit-1" })).resolves.toEqual({ ok: true, benefit: { ...saved, active: false } });
    expect(insertMock).toHaveBeenCalledWith(eventBenefits);
    expect(updateMock).toHaveBeenCalledWith(eventBenefits);
  });

  it("lists redemption history with the benefit and attendee labels", async () => {
    const redemption = {
      id: "redemption-1",
      eventId: "event-1",
      benefitId: "benefit-1",
      scope: "attendee" as const,
      attendeeId: "att-1",
      registrationId: "reg-1",
      actorId: "user-1",
      status: "active" as const,
      createdAt: new Date("2026-10-23T12:00:00Z"),
      annulledAt: null,
      annulledBy: null,
      annulmentReason: null,
    };
    selectMock.mockReturnValueOnce(selectChain([{
      redemption,
      benefitName: "Welcome kit",
      benefitKind: "gift",
      benefitPercentage: null,
      attendeeName: "Ada Lovelace",
      actorName: "staff@example.com",
    }]));

    await expect(listEventBenefitRedemptions("event-1")).resolves.toEqual([{
      ...redemption,
      benefitName: "Welcome kit",
      benefitKind: "gift",
      benefitPercentage: null,
      attendeeName: "Ada Lovelace",
      actorName: "staff@example.com",
    }]);
    expect(selectMock).toHaveBeenCalledWith({
      redemption: eventBenefitRedemptions,
      benefitName: eventBenefits.name,
      benefitKind: eventBenefits.kind,
      benefitPercentage: eventBenefits.percentage,
      attendeeName: eventAttendees.fullName,
      actorName: authUsers.email,
    });
  });

  it("looks up pass tokens and returns check-in, redemption, and available-benefit state", async () => {
    selectMock
      .mockReturnValueOnce(selectChain([checkedInAttendee]))
      .mockReturnValueOnce(selectChain([checkedInRegistration]))
      .mockReturnValueOnce(selectChain([configuredEvent]))
      .mockReturnValueOnce(selectChain([]))
      .mockReturnValueOnce(selectChain([gift]))
      .mockReturnValueOnce(selectChain([{ count: "0" }]));

    await expect(lookupBenefitRedemption({ eventId: "event-1", code: "pass-1" })).resolves.toMatchObject({
      ok: true,
      attendee: checkedInAttendee,
      registration: checkedInRegistration,
      redemption: null,
      benefits: [gift],
    });
  });

  it("requires check-in and enforces one active redemption by the configured scope", async () => {
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
    txSelectMock
      .mockReturnValueOnce(txChain([configuredEvent]))
      .mockReturnValueOnce(txChain([{ ...checkedInAttendee, checkedInAt: null }]))
      .mockReturnValueOnce(txChain([checkedInRegistration]));

    await expect(redeemBenefit({ eventId: "event-1", benefitId: "benefit-1", code: "pass-1", actorId: "user-1" })).resolves.toEqual({
      ok: false,
      reason: "not_checked_in",
    });

    txSelectMock
      .mockReturnValueOnce(txChain([configuredEvent]))
      .mockReturnValueOnce(txChain([checkedInAttendee]))
      .mockReturnValueOnce(txChain([checkedInRegistration]))
      .mockReturnValueOnce(txChain([{ id: "redemption-1", status: "active" }]));
    await expect(redeemBenefit({ eventId: "event-1", benefitId: "benefit-1", code: "pass-1", actorId: "user-1" })).resolves.toEqual({
      ok: false,
      reason: "already_redeemed",
    });
  });

  it("updates scope and catalog in one transaction and deactivates omitted benefits", async () => {
    const existing = { ...gift, id: "benefit-1", active: true };
    const omitted = { ...gift, id: "benefit-omitted", active: true };
    const updated = { ...existing, name: "Updated", active: true };
    const created = { ...gift, id: "benefit-2", active: true };
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
    txSelectMock
      .mockReturnValueOnce(txChain([{ ...configuredEvent, benefitRedemptionStartedAt: null }]))
      .mockReturnValueOnce(txChain([existing, omitted]));
    txUpdateMock
      .mockReturnValueOnce(txChain([updated]))
      .mockReturnValueOnce(txChain([{ ...omitted, active: false }]))
      .mockReturnValueOnce(txChain([{ ...configuredEvent, benefitRedemptionScope: "registration" }]));
    txInsertMock.mockReturnValue(txChain([created]));

    const result = await saveEventBenefitsConfiguration({
      eventId: "event-1",
      scope: "registration",
      benefits: [
        { benefitId: existing.id, kind: "gift", name: "Updated", quantity: 5, active: true },
        { kind: "gift", name: "New", quantity: 3, active: true },
      ],
    });

    expect(result).toEqual({ ok: true, event: expect.anything(), benefits: [updated, created, { ...omitted, active: false }] });
    expect(transactionMock).toHaveBeenCalledOnce();
    expect(txUpdateMock).toHaveBeenCalledWith(eventBenefits);
  });

  it("rejects a configuration scope change after redemption starts", async () => {
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
    txSelectMock.mockReturnValueOnce(selectChain([{ ...configuredEvent, benefitRedemptionStartedAt: new Date(), benefitRedemptionScope: "attendee" }]));

    await expect(saveEventBenefitsConfiguration({
      eventId: "event-1",
      scope: "registration",
      benefits: [],
    })).resolves.toEqual({ ok: false, reason: "scope_locked" });
  });

  it("redeems atomically, locks scope on first success, rejects capped stock, and annuls without deleting history", async () => {
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
    const redemption = { ...gift, id: "redemption-1", status: "active" as const };
    txSelectMock
      .mockReturnValueOnce(txChain([configuredEvent]))
      .mockReturnValueOnce(txChain([checkedInAttendee]))
      .mockReturnValueOnce(txChain([checkedInRegistration]))
      .mockReturnValueOnce(txChain([]))
      .mockReturnValueOnce(txChain([gift]))
      .mockReturnValueOnce(txChain([{ count: 0 }]));
    txInsertMock.mockReturnValueOnce(txChain([redemption]));
    txUpdateMock.mockReturnValueOnce(txChain([{ ...configuredEvent, benefitRedemptionStartedAt: expect.any(Date) }]));

    await expect(redeemBenefit({ eventId: "event-1", benefitId: "benefit-1", code: "ABCD2345", actorId: "user-1" })).resolves.toEqual({ ok: true, redemption });
    expect(txUpdateMock).toHaveBeenCalledWith(events);
    expect(txUpdateMock).not.toHaveBeenCalledWith(eventAttendees);

    txSelectMock
      .mockReturnValueOnce(txChain([configuredEvent]))
      .mockReturnValueOnce(txChain([checkedInAttendee]))
      .mockReturnValueOnce(txChain([checkedInRegistration]))
      .mockReturnValueOnce(txChain([]))
      .mockReturnValueOnce(txChain([gift]))
      .mockReturnValueOnce(txChain([{ count: 1 }]));
    await expect(redeemBenefit({ eventId: "event-1", benefitId: "benefit-1", code: "pass-1", actorId: "user-1" })).resolves.toEqual({ ok: false, reason: "stock_exhausted" });

    txSelectMock.mockReturnValueOnce(txChain([redemption]));
    txUpdateMock.mockReturnValueOnce(txChain([{ ...redemption, status: "annulled", annulledBy: "user-2", annulmentReason: "Correction" }]));
    await expect(annulBenefitRedemption({ eventId: "event-1", redemptionId: "redemption-1", actorId: "user-2", reason: "Correction" })).resolves.toMatchObject({ ok: true, redemption: { status: "annulled" } });
    expect(txUpdateMock).toHaveBeenCalledWith(eventBenefitRedemptions);
  });

  it("does not annul a redemption belonging to another event", async () => {
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
    txSelectMock.mockReturnValueOnce(txChain([{ id: "redemption-1", eventId: "event-b", status: "active" }]));

    await expect(annulBenefitRedemption({
      eventId: "event-a",
      redemptionId: "redemption-1",
      actorId: "user-1",
      reason: "Wrong event",
    })).resolves.toEqual({ ok: false, reason: "not_found" });
    expect(txUpdateMock).not.toHaveBeenCalled();
  });
});

// tasks.md 3.3-3.8 — registerForEvent: companions, capacity/waitlist, concurrency lock,
// duplicate-email mapping. design.md "Waitlist concurrency" / "Active-email uniqueness".
describe("events service — registerForEvent", () => {
  const unlimitedEvent = { ...baseEvent, status: "published" as const, capacity: null };

  beforeEach(() => {
    vi.resetAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ execute: txExecuteMock, select: txSelectMock, insert: txInsertMock, update: txUpdateMock, delete: txDeleteMock }),
    );
  });

  it("confirms the primary attendee when the event has unlimited capacity", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    const attendeeRow = { id: "att-1", email: "ada@example.com" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockReturnValueOnce(txChain([attendeeRow]));

    const result = await registerForEvent({
      eventId: "event-1",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result).toEqual({ ok: true, registration: registrationRow, attendees: [attendeeRow] });
    expect(txExecuteMock).toHaveBeenCalledTimes(1);
  });

  it("persists the public primary attendee state without copying it to companions", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    const attendeeRows = [
      { id: "att-1", email: "ada@example.com", state: "jalisco" },
      { id: "att-2", email: "alan@example.com", state: null },
    ];
    const firstInsert = txChain([registrationRow]);
    const attendeeInsert = txChain([attendeeRows[0]]);
    txInsertMock.mockReturnValueOnce(firstInsert).mockReturnValueOnce(attendeeInsert).mockReturnValueOnce(txChain([attendeeRows[1]]));

    const result = await registerForEvent({
      eventId: "event-1",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com", state: "jalisco" },
      companions: [{ fullName: "Alan Turing", email: "alan@example.com" }],
    });

    expect(txInsertMock).toHaveBeenNthCalledWith(2, eventAttendees);
    expect((attendeeInsert.values as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ state: "jalisco" });
    expect((txInsertMock.mock.results[2].value.values as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ state: undefined });
    expect(result).toEqual({ ok: true, registration: registrationRow, attendees: attendeeRows });
  });

  it("waitlists the whole group when confirmed seats would exceed capacity", async () => {
    const limitedEvent = { ...unlimitedEvent, capacity: 1 };
    txSelectMock
      .mockReturnValueOnce(txChain([limitedEvent]))
      .mockReturnValueOnce(txChain([{ seatsUsed: 1 }]));
    const registrationRow = { id: "reg-1", status: "waitlisted" };
    const attendeeRow = { id: "att-1", email: "ada@example.com" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockReturnValueOnce(txChain([attendeeRow]));

    const result = await registerForEvent({
      eventId: "event-1",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.registration.status).toBe("waitlisted");
  });

  it("returns event_not_found when the event id does not resolve", async () => {
    txSelectMock.mockReturnValueOnce(txChain([]));

    const result = await registerForEvent({
      eventId: "missing",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "event_not_found" });
    expect(txInsertMock).not.toHaveBeenCalled();
  });

  it("returns event_not_found for a draft event on the public source (draft never publicly reachable)", async () => {
    txSelectMock.mockReturnValueOnce(txChain([{ ...unlimitedEvent, status: "draft" }]));

    const result = await registerForEvent({
      eventId: "event-1",
      source: "public",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "event_not_found" });
  });

  it("allows admin_added registrations onto a draft event", async () => {
    txSelectMock.mockReturnValueOnce(txChain([{ ...unlimitedEvent, status: "draft" }]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    const attendeeRow = { id: "att-1" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockReturnValueOnce(txChain([attendeeRow]));

    const result = await registerForEvent({
      eventId: "event-1",
      source: "admin_added",
      primary: { fullName: "Staff Entry", email: "staff@example.com" },
    });

    expect(result.ok).toBe(true);
  });

  it("maps the active-email unique-violation to duplicate_email instead of rethrowing", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockImplementationOnce(() => {
      throw { code: "23505", constraint_name: "event_attendees_event_email_active_unique" };
    });

    const result = await registerForEvent({
      eventId: "event-1",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "duplicate_email" });
  });

  // Regression: live-tested, this crashed the page instead of showing the friendly message.
  // drizzle-orm's postgres-js driver actually throws a `DrizzleQueryError` wrapper whose OWN
  // `code`/`constraint_name` are undefined — the real Postgres fields live on `error.cause`.
  it("maps a wrapped (DrizzleQueryError-shaped) unique-violation to duplicate_email, reading error.cause", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockImplementationOnce(() => {
      throw {
        message: "Failed query: insert into ...",
        cause: { code: "23505", constraint_name: "event_attendees_event_email_active_unique" },
      };
    });

    const result = await registerForEvent({
      eventId: "event-1",
      primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "duplicate_email" });
  });

  it("rethrows a unique-violation unrelated to the active-email index", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    const otherError = { code: "23505", constraint_name: "event_attendees_event_backup_code_unique" };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockImplementationOnce(() => {
      throw otherError;
    });

    await expect(
      registerForEvent({
        eventId: "event-1",
        primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
      }),
    ).rejects.toBe(otherError);
  });

  it("rethrows a wrapped unique-violation unrelated to the active-email index", async () => {
    txSelectMock.mockReturnValueOnce(txChain([unlimitedEvent]));
    const registrationRow = { id: "reg-1", status: "confirmed" };
    const otherError = {
      message: "Failed query",
      cause: { code: "23505", constraint_name: "event_attendees_event_backup_code_unique" },
    };
    txInsertMock.mockReturnValueOnce(txChain([registrationRow])).mockImplementationOnce(() => {
      throw otherError;
    });

    await expect(
      registerForEvent({
        eventId: "event-1",
        primary: { fullName: "Ada Lovelace", email: "ada@example.com" },
      }),
    ).rejects.toBe(otherError);
  });
});

// Admin feedback round ("master form" to add more companions to an ALREADY-submitted
// registration): same per-event capacity lock as registerForEvent, but scoped to one existing
// registration — the new attendee joins that registration's existing status rather than deciding
// a fresh confirmed/waitlisted split.
describe("events service — addAttendeeToRegistration", () => {
  const confirmedRegistration = { id: "reg-1", eventId: "event-1", organizationId: "org-1", status: "confirmed" as const, reviewStatus: "approved" as const, cancelToken: "cancel-token-1" };
  const waitlistedRegistration = { ...confirmedRegistration, status: "waitlisted" as const, reviewStatus: "waitlisted" as const };
  const cancelledRegistration = { ...confirmedRegistration, status: "cancelled" as const };

  beforeEach(() => {
    vi.clearAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ execute: txExecuteMock, select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
  });

  it("returns registration_not_found when the registration doesn't exist in this organization", async () => {
    txSelectMock.mockReturnValueOnce(txChain([]));

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "registration_not_found" });
    expect(txInsertMock).not.toHaveBeenCalled();
  });

  it("returns cancelled for a cancelled registration, without locking the event", async () => {
    txSelectMock.mockReturnValueOnce(txChain([cancelledRegistration]));

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "cancelled" });
    expect(txExecuteMock).not.toHaveBeenCalled();
  });

  it("adds an attendee to a confirmed registration under capacity", async () => {
    const newAttendee = { id: "att-2", registrationId: "reg-1", fullName: "Alan Turing" };
    txSelectMock
      .mockReturnValueOnce(txChain([confirmedRegistration]))
      .mockReturnValueOnce(txChain([{ ...baseEvent, capacity: 10 }]))
      .mockReturnValueOnce(txChain([{ seatsUsed: 1 }]));
    txInsertMock.mockReturnValueOnce(txChain([newAttendee]));

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({
      ok: true,
      attendee: newAttendee,
      registrationStatus: "confirmed",
      reviewStatus: "approved",
      cancelToken: "cancel-token-1",
    });
  });

  it("rejects adding to a confirmed registration when the event is at capacity", async () => {
    txSelectMock
      .mockReturnValueOnce(txChain([confirmedRegistration]))
      .mockReturnValueOnce(txChain([{ ...baseEvent, capacity: 1 }]))
      .mockReturnValueOnce(txChain([{ seatsUsed: 1 }]));

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "at_capacity" });
    expect(txInsertMock).not.toHaveBeenCalled();
  });

  it("adds an attendee to a waitlisted registration without checking capacity", async () => {
    const newAttendee = { id: "att-2", registrationId: "reg-1", fullName: "Alan Turing" };
    txSelectMock
      .mockReturnValueOnce(txChain([waitlistedRegistration]))
      .mockReturnValueOnce(txChain([{ ...baseEvent, capacity: 1 }]));
    txInsertMock.mockReturnValueOnce(txChain([newAttendee]));

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({
      ok: true,
      attendee: newAttendee,
      registrationStatus: "waitlisted",
      reviewStatus: "waitlisted",
      cancelToken: "cancel-token-1",
    });
  });

  it("maps a duplicate-email violation to duplicate_email", async () => {
    txSelectMock
      .mockReturnValueOnce(txChain([confirmedRegistration]))
      .mockReturnValueOnce(txChain([{ ...baseEvent, capacity: null }]));
    txInsertMock.mockImplementationOnce(() => {
      throw { cause: { code: "23505", constraint_name: "event_attendees_event_email_active_unique" } };
    });

    const result = await addAttendeeToRegistration({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alan Turing", email: "alan@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "duplicate_email" });
  });
});

describe("events service — updatePrimaryAttendee", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps a duplicate email violation to duplicate_email", async () => {
    selectMock.mockReturnValue(
      selectChain([
        {
          event_attendees: {
            id: "att-1",
            fullName: "Ada Lovelace",
            email: "ada@example.com",
            phone: null,
            company: null,
            jobTitle: null,
            occupation: "manufacturer",
          },
        },
      ]),
    );
    const update = updateChain([]);
    update.returning.mockRejectedValue({
      cause: { code: "23505", constraint_name: "event_attendees_event_email_active_unique" },
    });
    updateMock.mockReturnValue(update);

    const result = await updatePrimaryAttendee({
      registrationId: "reg-1",
      organizationId: "org-1",
      attendee: { fullName: "Alonso Cabrera", email: "existing@example.com" },
    });

    expect(result).toEqual({ ok: false, reason: "duplicate_email" });
  });
});

// tasks.md 3.10 — cancelRegistrationByToken: invalid/unknown token is a no-op, a cancelled
// registration is idempotent, and cancelling a confirmed registration promotes exactly the oldest
// waitlisted one (design.md "Waitlist concurrency").
describe("events service — cancelRegistrationByToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ execute: txExecuteMock, select: txSelectMock, insert: txInsertMock, update: txUpdateMock }),
    );
  });

  it("returns invalid_token when no registration matches the cancel token", async () => {
    txSelectMock.mockReturnValueOnce(txChain([]));

    const result = await cancelRegistrationByToken("unknown-token");

    expect(result).toEqual({ ok: false, reason: "invalid_token" });
    expect(txExecuteMock).not.toHaveBeenCalled();
  });

  it("returns already_cancelled without re-locking or re-cancelling", async () => {
    txSelectMock.mockReturnValueOnce(
      txChain([{ id: "reg-1", eventId: "event-1", status: "cancelled" }]),
    );

    const result = await cancelRegistrationByToken("cancel-token-1");

    expect(result).toEqual({ ok: false, reason: "already_cancelled" });
    expect(txExecuteMock).not.toHaveBeenCalled();
    expect(txUpdateMock).not.toHaveBeenCalled();
  });

  it("cancels a waitlisted registration and does not look for anyone to promote", async () => {
    const cancelledRow = { id: "reg-1", eventId: "event-1", status: "cancelled" };
    txSelectMock.mockReturnValueOnce(
      txChain([{ id: "reg-1", eventId: "event-1", status: "waitlisted" }]),
    );
    txUpdateMock
      .mockReturnValueOnce(txChain([cancelledRow]))
      .mockReturnValueOnce(txChain([]));

    const result = await cancelRegistrationByToken("cancel-token-1");

    expect(result).toEqual({ ok: true, registration: cancelledRow });
    expect(txSelectMock).toHaveBeenCalledTimes(1);
  });

  it("cancels a confirmed registration and promotes the oldest waitlisted one", async () => {
    const cancelledRow = { id: "reg-1", eventId: "event-1", status: "cancelled" };
    const oldestWaitlisted = { id: "reg-2", eventId: "event-1", status: "waitlisted" };
    const promotedRow = { id: "reg-2", eventId: "event-1", status: "confirmed" };
    const promotedAttendees = [{ id: "att-2", email: "alan@example.com" }];

    txSelectMock
      .mockReturnValueOnce(txChain([{ id: "reg-1", eventId: "event-1", status: "confirmed" }]))
      .mockReturnValueOnce(txChain([oldestWaitlisted]))
      .mockReturnValueOnce(txChain(promotedAttendees));
    txUpdateMock
      .mockReturnValueOnce(txChain([cancelledRow]))
      .mockReturnValueOnce(txChain([]))
      .mockReturnValueOnce(txChain([promotedRow]));

    const result = await cancelRegistrationByToken("cancel-token-1");

    expect(result).toEqual({
      ok: true,
      registration: cancelledRow,
      promoted: { registration: promotedRow, attendees: promotedAttendees },
    });
  });

  it("cancels a confirmed registration with nobody left on the waitlist to promote", async () => {
    const cancelledRow = { id: "reg-1", eventId: "event-1", status: "cancelled" };
    txSelectMock
      .mockReturnValueOnce(txChain([{ id: "reg-1", eventId: "event-1", status: "confirmed" }]))
      .mockReturnValueOnce(txChain([]));
    txUpdateMock.mockReturnValueOnce(txChain([cancelledRow])).mockReturnValueOnce(txChain([]));

    const result = await cancelRegistrationByToken("cancel-token-1");

    expect(result).toEqual({ ok: true, registration: cancelledRow });
  });
});

// Service-layer primitives needed before any CRUD/registration logic lands (tasks.md 1.8):
// backup-code alphabet/length, opaque pass/cancel tokens, and email normalization used by the
// partial unique index on event_attendees.
describe("events service — backup codes", () => {
  it("uses the 32-char Crockford base32 alphabet, excluding I/L/O/U", () => {
    expect(CROCKFORD_BASE32_ALPHABET).toHaveLength(32);
    for (const excluded of ["I", "L", "O", "U"]) {
      expect(CROCKFORD_BASE32_ALPHABET).not.toContain(excluded);
    }
  });

  it("generates an 8-character code drawn only from the Crockford alphabet", () => {
    const code = generateBackupCode();
    expect(code).toHaveLength(8);
    for (const char of code) {
      expect(CROCKFORD_BASE32_ALPHABET).toContain(char);
    }
  });

  it("generates different codes across calls (collision-regeneration precondition)", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateBackupCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});

describe("events service — opaque tokens", () => {
  it("generates a URL-safe base64 token with no padding or reserved characters", () => {
    const token = generateOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(40);
  });

  it("generates different tokens across calls", () => {
    expect(generateOpaqueToken()).not.toBe(generateOpaqueToken());
  });
});

describe("events service — email normalization", () => {
  it("lowercases and trims the email", () => {
    expect(normalizeEmail("  Someone@Example.COM  ")).toBe("someone@example.com");
  });

  it("is stable under repeated normalization", () => {
    const once = normalizeEmail("Person@Domain.com");
    expect(normalizeEmail(once)).toBe(once);
  });
});

// tasks.md 4.1/4.2 — check-in by pass_token or backup_code, scoped to the event the staff member
// is checking people into; re-scan is idempotent (no mutation, returns the prior timestamp).
describe("events service — checkInAttendee", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ execute: txExecuteMock, select: selectMock, update: updateMock }),
    );
  });

  it("returns not_found when neither pass_token nor backup_code is given", async () => {
    const result = await checkInAttendee({ eventId: "event-1", checkedInBy: "staff-1" });

    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect(selectMock).not.toHaveBeenCalled();
  });

  it("returns not_found when no attendee matches the pass token for this event", async () => {
    selectMock.mockReturnValue(selectChain([]));

    const result = await checkInAttendee({
      eventId: "event-1",
      passToken: "unknown-token",
      checkedInBy: "staff-1",
    });

    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("checks in an attendee by pass token and flips the registration to checked_in", async () => {
    const attendee = {
      id: "att-1",
      eventId: "event-1",
      registrationId: "reg-1",
      passToken: "pass-token-1",
      checkedInAt: null,
    };
    const checkedInAttendee = { ...attendee, checkedInAt: new Date("2026-11-01T18:05:00Z"), checkedInBy: "staff-1" };
    selectMock.mockReturnValueOnce(selectChain([attendee]));
    updateMock
      .mockReturnValueOnce(updateChain([checkedInAttendee]))
      .mockReturnValueOnce(updateChain([{ id: "reg-1", status: "checked_in" }]));

    const result = await checkInAttendee({
      eventId: "event-1",
      passToken: "pass-token-1",
      checkedInBy: "staff-1",
    });

    expect(result).toEqual({ ok: true, attendee: checkedInAttendee, alreadyCheckedIn: false });
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(txExecuteMock.mock.invocationCallOrder[0]).toBeLessThan(selectMock.mock.invocationCallOrder[0]);
  });

  it("checks in an attendee by backup code scoped to the event", async () => {
    const attendee = {
      id: "att-1",
      eventId: "event-1",
      registrationId: "reg-1",
      backupCode: "ABCD1234",
      checkedInAt: null,
    };
    const checkedInAttendee = { ...attendee, checkedInAt: new Date(), checkedInBy: "staff-1" };
    const chain = selectChain([attendee]);
    selectMock.mockReturnValueOnce(chain);
    updateMock
      .mockReturnValueOnce(updateChain([checkedInAttendee]))
      .mockReturnValueOnce(updateChain([{ id: "reg-1", status: "checked_in" }]));

    await checkInAttendee({ eventId: "event-1", backupCode: "ABCD1234", checkedInBy: "staff-1" });

    expect(chain.where).toHaveBeenCalledWith(
      and(eq(eventAttendees.eventId, "event-1"), eq(eventAttendees.isActive, true), eq(eventAttendees.backupCode, "ABCD1234")),
    );
  });

  it("is idempotent on re-scan: returns the prior timestamp without mutating anything", async () => {
    const alreadyCheckedIn = {
      id: "att-1",
      eventId: "event-1",
      registrationId: "reg-1",
      passToken: "pass-token-1",
      checkedInAt: new Date("2026-11-01T18:00:00Z"),
      checkedInBy: "staff-0",
    };
    selectMock.mockReturnValueOnce(selectChain([alreadyCheckedIn]));

    const result = await checkInAttendee({
      eventId: "event-1",
      passToken: "pass-token-1",
      checkedInBy: "staff-1",
    });

    expect(result).toEqual({ ok: true, attendee: alreadyCheckedIn, alreadyCheckedIn: true });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("locks the event before confirmation check-in and makes registration protection sticky", async () => {
    const attendee = { id: "att-1", registrationId: "reg-1", checkedInAt: new Date() };
    const registrationUpdate = updateChain([]);
    updateMock.mockReturnValueOnce(updateChain([attendee])).mockReturnValueOnce(registrationUpdate);
    await expect(confirmAttendeeCheckIn({ eventId: "event-1", attendeeId: "att-1", checkedInBy: "staff-1" }))
      .resolves.toEqual({ ok: true, attendee, alreadyCheckedIn: false });
    expect(txExecuteMock.mock.invocationCallOrder[0]).toBeLessThan(updateMock.mock.invocationCallOrder[0]);
    expect(registrationUpdate.set).toHaveBeenCalledWith({ status: "checked_in", deletionProtected: true });
  });
});

// tasks.md 4.3 — reminder-due arithmetic as a pure function (design.md "Testing Strategy"),
// separated from the query so the window logic is testable without a real clock/SQL interval.
describe("events service — isReminderDue", () => {
  const startsAt = new Date("2026-11-01T18:00:00Z");

  it("is not due more than the offset before the start time", () => {
    const now = new Date("2026-11-01T16:00:00Z"); // 2h before, offset is 60min
    expect(isReminderDue(now, startsAt, 60)).toBe(false);
  });

  it("is due exactly at the offset window and up to the start time", () => {
    const atWindowOpen = new Date("2026-11-01T17:00:00Z"); // exactly 60min before
    const justBeforeStart = new Date("2026-11-01T17:59:00Z");
    expect(isReminderDue(atWindowOpen, startsAt, 60)).toBe(true);
    expect(isReminderDue(justBeforeStart, startsAt, 60)).toBe(true);
  });

  it("is no longer due once the event has started", () => {
    const afterStart = new Date("2026-11-01T18:00:00Z");
    expect(isReminderDue(afterStart, startsAt, 60)).toBe(false);
  });

  // Direct coverage for the BMIGHTY 48h reminder's exact offset (reminderOffsetMinutes = 2880),
  // not just a generic offset — pinned per user request to prove the 48h cron path works.
  describe("48h offset (reminderOffsetMinutes = 2880)", () => {
    const REMINDER_OFFSET_48H_MINUTES = 2880;

    it("is due exactly 48h before the start time (inclusive boundary)", () => {
      const exactly48hBefore = new Date(startsAt.getTime() - 48 * 60 * 60_000);
      expect(isReminderDue(exactly48hBefore, startsAt, REMINDER_OFFSET_48H_MINUTES)).toBe(true);
    });

    it("is not due one minute before the 48h mark", () => {
      const oneMinuteBeforeWindow = new Date(startsAt.getTime() - 48 * 60 * 60_000 - 60_000);
      expect(isReminderDue(oneMinuteBeforeWindow, startsAt, REMINDER_OFFSET_48H_MINUTES)).toBe(false);
    });

    it("is not due one minute after the event has started", () => {
      const oneMinuteAfterStart = new Date(startsAt.getTime() + 60_000);
      expect(isReminderDue(oneMinuteAfterStart, startsAt, REMINDER_OFFSET_48H_MINUTES)).toBe(false);
    });
  });
});

// tasks.md 4.3 — the reminder webhook's data source: confirmed, active attendees of a published
// event whose reminder window is open right now.
describe("events service — listDueReminderAttendees", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only attendees whose event's reminder window is currently open", async () => {
    const now = new Date("2026-11-01T17:30:00Z");
    const dueEvent = { ...baseEvent, id: "event-due", status: "published" as const, startsAt: new Date("2026-11-01T18:00:00Z"), reminderOffsetMinutes: 60 };
    const notYetDueEvent = { ...baseEvent, id: "event-not-due", status: "published" as const, startsAt: new Date("2026-11-03T18:00:00Z"), reminderOffsetMinutes: 60 };
    const attendeeDue = { id: "att-1", eventId: "event-due" };
    const attendeeNotDue = { id: "att-2", eventId: "event-not-due" };
    selectMock.mockReturnValue(
      selectChain([
        { event: dueEvent, attendee: attendeeDue, cancelToken: "cancel-token-due" },
        { event: notYetDueEvent, attendee: attendeeNotDue, cancelToken: "cancel-token-not-due" },
      ]),
    );

    const result = await listDueReminderAttendees(now);

    expect(result).toEqual([{ event: dueEvent, attendee: attendeeDue, cancelToken: "cancel-token-due" }]);
  });

  // Direct coverage for the BMIGHTY 48h reminder offset end-to-end at the query level, and that
  // the registration's cancelToken (needed to build the email's manageUrl) rides along on the row.
  it("includes a 48h-due attendee and its registration cancelToken", async () => {
    const now = new Date("2026-11-04T18:00:00Z"); // exactly 48h before startsAt
    const dueEvent = {
      ...baseEvent,
      id: "event-48h",
      status: "published" as const,
      startsAt: new Date("2026-11-06T18:00:00Z"),
      reminderOffsetMinutes: 2880,
    };
    const attendeeDue = { id: "att-48h", eventId: "event-48h" };
    selectMock.mockReturnValue(
      selectChain([{ event: dueEvent, attendee: attendeeDue, cancelToken: "cancel-token-48h" }]),
    );

    const result = await listDueReminderAttendees(now);

    expect(result).toEqual([{ event: dueEvent, attendee: attendeeDue, cancelToken: "cancel-token-48h" }]);
  });

  it("excludes events with no reminder configured", async () => {
    const now = new Date("2026-11-01T17:30:00Z");
    const noReminderEvent = { ...baseEvent, id: "event-x", status: "published" as const, startsAt: new Date("2026-11-01T18:00:00Z"), reminderOffsetMinutes: null };
    selectMock.mockReturnValue(
      selectChain([{ event: noReminderEvent, attendee: { id: "att-1", eventId: "event-x" } }]),
    );

    const result = await listDueReminderAttendees(now);
    expect(result).toEqual([]);
  });
});

// tasks.md 5.5 — the dashboard's "visits" counter (design.md Open Questions, resolved in PR5):
// a plain increment on `events.visit_count`, never a write into `tracking_events`.
describe("events service — recordEventVisit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("increments the visit counter for a published event by slug", async () => {
    const chain = updateChain([]);
    updateMock.mockReturnValue(chain);

    await recordEventVisit("launch-day");

    expect(updateMock).toHaveBeenCalledWith(events);
    expect(chain.where).toHaveBeenCalledWith(
      and(eq(events.slug, "launch-day"), eq(events.status, "published")),
    );
  });
});

// tasks.md 5.1/5.2 — registrations admin: scoped to event+organization, optional status filter,
// attendees (companions/contact/pass status) joined back onto each registration.
describe("events service — listRegistrations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists registrations scoped to the event/org with their attendees joined", async () => {
    const registration = {
      id: "reg-1",
      eventId: "event-1",
      organizationId: "org-1",
      status: "confirmed",
      createdAt: new Date("2026-10-01T00:00:00Z"),
    };
    const attendee = { id: "att-1", registrationId: "reg-1", fullName: "Ada Lovelace" };
    selectMock
      .mockReturnValueOnce(selectChain([registration]))
      .mockReturnValueOnce(selectChain([attendee]));

    const result = await listRegistrations("event-1", "org-1");

    expect(result).toEqual([{ ...registration, attendees: [attendee] }]);
  });

  it("filters by status when given", async () => {
    const chain = selectChain([]);
    selectMock.mockReturnValueOnce(chain);

    await listRegistrations("event-1", "org-1", { status: "waitlisted" });

    expect(chain.where).toHaveBeenCalledWith(
      and(
        eq(eventRegistrations.eventId, "event-1"),
        eq(eventRegistrations.organizationId, "org-1"),
        eq(eventRegistrations.status, "waitlisted"),
      ),
    );
  });

  it("returns an empty array without querying attendees when there are no registrations", async () => {
    selectMock.mockReturnValueOnce(selectChain([]));

    const result = await listRegistrations("event-1", "org-1");

    expect(result).toEqual([]);
    expect(selectMock).toHaveBeenCalledTimes(1);
  });

  it("filters by a free-text query matched against any attendee's name or email", async () => {
    const registrationA = { id: "reg-a", eventId: "event-1", organizationId: "org-1", status: "confirmed" };
    const registrationB = { id: "reg-b", eventId: "event-1", organizationId: "org-1", status: "confirmed" };
    const attendeeA = { id: "att-a", registrationId: "reg-a", fullName: "Ada Lovelace", email: "ada@example.com" };
    const attendeeB = { id: "att-b", registrationId: "reg-b", fullName: "Alan Turing", email: "alan@example.com" };
    selectMock
      .mockReturnValueOnce(selectChain([registrationA, registrationB]))
      .mockReturnValueOnce(selectChain([attendeeA, attendeeB]));

    const result = await listRegistrations("event-1", "org-1", { q: "ada" });

    expect(result).toEqual([{ ...registrationA, attendees: [attendeeA] }]);
  });
});

// tasks.md 5.5/5.6 — ADMIN-only per-event dashboard numbers.
describe("events service — getEventInsights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns undefined when the event is not found or outside the organization", async () => {
    selectMock.mockReturnValueOnce(selectChain([]));

    const result = await getEventInsights("event-1", "org-1");
    expect(result).toBeUndefined();
  });

  it("computes visits/registrations/attendance/conversion", async () => {
    const event = {
      ...baseEvent,
      visitCount: 100,
      capacity: 100,
      collectCompany: true,
      registrationFormConfig: null,
    };
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 40 }]))
      .mockReturnValueOnce(selectChain([{ total: 10 }]))
      .mockReturnValueOnce(selectChain([{ total: 42 }]))
      .mockReturnValueOnce(selectChain([{ company: " Shades " }, { company: "shades" }, { company: "Acme" }]));

    const result = await getEventInsights("event-1", "org-1");

    expect(result).toEqual({
      visits: 100,
      registrations: 40,
      people: 3,
      companies: 2,
      attendance: 10,
      attendanceRate: 10 / 42,
      conversion: 0.4,
      confirmedSeats: 42,
      capacity: 100,
    });
  });

  it("returns a null conversion (not 0) when there have been no visits yet", async () => {
    const event = { ...baseEvent, visitCount: 0 };
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([]));

    const result = await getEventInsights("event-1", "org-1");
    expect(result?.conversion).toBeNull();
  });

  it("returns confirmed seats separately from registration count", async () => {
    const event = { ...baseEvent, capacity: 100 };
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 2 }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([{ total: 3 }]))
      .mockReturnValueOnce(selectChain([]));

    const result = await getEventInsights("event-1", "org-1");

    expect(result?.confirmedSeats).toBe(3);
    expect(result?.capacity).toBe(100);
  });

  it("keeps checked-in attendees in the confirmed seat metric", async () => {
    const event = { ...baseEvent, capacity: 100 };
    const confirmedSeatsQuery = selectChain([{ total: 42 }]);
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 10 }]))
      .mockReturnValueOnce(selectChain([{ total: 10 }]))
      .mockReturnValueOnce(confirmedSeatsQuery)
      .mockReturnValueOnce(selectChain([]));

    await getEventInsights("event-1", "org-1");

    expect(confirmedSeatsQuery.where).toHaveBeenCalledWith(
      and(
        eq(eventAttendees.eventId, "event-1"),
        eq(eventAttendees.isActive, true),
        inArray(eventRegistrations.status, ["confirmed", "checked_in"]),
      ),
    );
  });

  it("returns a null capacity for unlimited events", async () => {
    const event = { ...baseEvent, capacity: null };
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 2 }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([{ total: 2 }]))
      .mockReturnValueOnce(selectChain([]));


    const result = await getEventInsights("event-1", "org-1");

    expect(result?.capacity).toBeNull();
    expect(result?.confirmedSeats).toBe(2);
  });

  it("returns no companies when the event does not collect company data", async () => {
    const event = { ...baseEvent, collectCompany: false };
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain([{ total: 1 }]))
      .mockReturnValueOnce(selectChain([{ total: 0 }]))
      .mockReturnValueOnce(selectChain([{ total: 1 }]))
      .mockReturnValueOnce(selectChain([{ company: "Acme" }]));

    const result = await getEventInsights("event-1", "org-1");

    expect(result?.people).toBe(1);
    expect(result?.companies).toBeNull();
  });
});

describe("events service — transferPrimaryAttendee", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) => callback({ select: txSelectMock, update: txUpdateMock }));
  });

  it("updates the explicit primary in place, rotates credentials, and preserves registration consents", async () => {
    const primary = { id: "att-1", registrationId: "reg-1", eventId: "event-1", organizationId: "org-1", isPrimary: true, isActive: true, checkedInAt: null, fullName: "Old Primary", email: "old@example.com", passToken: "old-pass", backupCode: "OLD12345" };
    const registration = { id: "reg-1", eventId: "event-1", organizationId: "org-1", status: "confirmed", reviewStatus: "approved", cancelToken: "cancel-token", consents: { privacyAcceptedAt: "2026-01-01T00:00:00.000Z", termsAcceptedAt: "2026-01-01T00:00:00.000Z", marketingAcceptedAt: "2026-01-01T00:00:00.000Z" } };
    const updated = { ...primary, fullName: "New Primary", email: "new@example.com", passToken: "new-pass", backupCode: "NEW12345" };
    txSelectMock.mockReturnValueOnce(txChain([{ attendee: primary, registration }]));
    txUpdateMock.mockReturnValueOnce(txChain([updated]));

    const result = await transferPrimaryAttendee({ attendeeId: primary.id, organizationId: "org-1", attendee: { fullName: "New Primary", email: "new@example.com" } });

    expect(result).toMatchObject({ ok: true, attendee: updated, previous: { fullName: "Old Primary", email: "old@example.com" }, registrationStatus: "confirmed", reviewStatus: "approved" });
    expect(updated.passToken).not.toBe(primary.passToken);
    expect(updated.backupCode).not.toBe(primary.backupCode);
    expect(txUpdateMock).toHaveBeenCalledWith(expect.anything());
    expect((txUpdateMock.mock.results[0].value as { set: ReturnType<typeof vi.fn> }).set).toHaveBeenCalledWith(expect.objectContaining({ isPrimary: true, isActive: true }));
  });

  it.each([
    ["already_checked_in", { checkedInAt: new Date() }],
    ["inactive", { isActive: false }],
  ] as const)("rejects a primary transfer when the current primary is %s", async (reason, changes) => {
    txSelectMock.mockReturnValueOnce(txChain([{ attendee: { id: "att-1", isPrimary: true, isActive: true, checkedInAt: null, ...changes }, registration: { id: "reg-1", status: "confirmed", reviewStatus: "approved" } }]));
    await expect(transferPrimaryAttendee({ attendeeId: "att-1", organizationId: "org-1", attendee: { fullName: "New", email: "new@example.com" } })).resolves.toEqual({ ok: false, reason });
    expect(txUpdateMock).not.toHaveBeenCalled();
  });
});

describe("events service — getEventDashboardData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns actionable status, attention, activity, and recent registration data", async () => {
    const event = { ...baseEvent, id: "event-1" };
    const registrations = [
      { id: "reg-1", eventId: "event-1", organizationId: "org-1", status: "pending_review", reviewStatus: "new", createdAt: new Date("2026-10-22T10:00:00Z"), requestedMoreCompanions: true },
      { id: "reg-2", eventId: "event-1", organizationId: "org-1", status: "confirmed", reviewStatus: "approved", createdAt: new Date("2026-10-21T10:00:00Z"), requestedMoreCompanions: false },
      { id: "reg-3", eventId: "event-1", organizationId: "org-1", status: "waitlisted", reviewStatus: "new", createdAt: new Date("2026-10-20T10:00:00Z"), requestedMoreCompanions: false },
      { id: "reg-4", eventId: "event-1", organizationId: "org-1", status: "cancelled", reviewStatus: "rejected", createdAt: new Date("2026-10-19T10:00:00Z"), requestedMoreCompanions: false },
      { id: "reg-5", eventId: "event-1", organizationId: "org-1", status: "confirmed", reviewStatus: "approved", createdAt: new Date("2026-10-18T10:00:00Z"), requestedMoreCompanions: false },
      { id: "reg-6", eventId: "event-1", organizationId: "org-1", status: "rejected", reviewStatus: "rejected", createdAt: new Date("2026-10-17T10:00:00Z"), requestedMoreCompanions: false },
    ];
    const attendees = [
      { id: "att-1", registrationId: "reg-1", eventId: "event-1", isPrimary: true, isActive: true, checkedInAt: null, fullName: "Ada Lovelace", email: "ada@example.com" },
      { id: "att-2", registrationId: "reg-2", eventId: "event-1", isPrimary: true, isActive: true, checkedInAt: null, fullName: "Alan Turing", email: "alan@example.com" },
      { id: "att-3", registrationId: "reg-2", eventId: "event-1", isActive: true, checkedInAt: new Date("2026-10-22T11:00:00Z"), fullName: "Grace Hopper", email: "grace@example.com" },
      { id: "att-4", registrationId: "reg-3", eventId: "event-1", isPrimary: true, isActive: true, checkedInAt: null, fullName: "Linus Torvalds", email: "linus@example.com" },
      { id: "att-5", registrationId: "reg-5", eventId: "event-1", isPrimary: true, isActive: true, checkedInAt: null, fullName: "Margaret Hamilton", email: "margaret@example.com" },
    ];
    selectMock
      .mockReturnValueOnce(selectChain([event]))
      .mockReturnValueOnce(selectChain(registrations))
      .mockReturnValueOnce(selectChain(attendees));

    const result = await getEventDashboardData("event-1", "org-1");

    expect(result?.statuses).toEqual(expect.arrayContaining([
      { status: "pending_review", count: 1 },
      { status: "confirmed", count: 2 },
      { status: "waitlisted", count: 1 },
      { status: "cancelled", count: 1 },
      { status: "rejected", count: 1 },
    ]));
    expect(result?.attention).toEqual({
      pendingReview: 1,
      waitlisted: 1,
      confirmedWithoutCheckIn: 2,
      requestedCompanions: 1,
    });
    expect(result?.recentRegistrations).toHaveLength(5);
    expect(result?.recentRegistrations[0]).toMatchObject({ id: "reg-1", primaryName: "Ada Lovelace", attendeeCount: 1 });
    expect(result?.activity).toHaveLength(14);
  });
});

// Admin feedback round ("poder generar un webhook por evento") — admin supplies the destination
// URL, we generate the signing secret exactly once (the first time a URL is saved with no secret
// yet), never silently regenerating it on every edit.
describe("events service — setEventWebhookUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dnsLookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  });

  it("denies a non-admin without updating anything", async () => {
    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "MARKETING_USER",
      webhookUrl: "https://example.com/webhook",
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(selectMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("generates a secret when setting a URL for the first time (no existing secret)", async () => {
    selectMock.mockReturnValue(selectChain([{ ...baseEvent, webhookUrl: null, webhookSecret: null }]));
    const updated = { ...baseEvent, webhookUrl: "https://example.com/webhook", webhookSecret: "generated-secret" };
    const chain = updateChain([updated]);
    updateMock.mockReturnValue(chain);

    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "https://example.com/webhook",
    });

    expect(result).toEqual({ ok: true, event: updated });
    const setCall = chain.set.mock.calls[0][0];
    expect(setCall.webhookUrl).toBe("https://example.com/webhook");
    expect(typeof setCall.webhookSecret).toBe("string");
    expect(setCall.webhookSecret.length).toBeGreaterThan(20);
  });

  it("keeps the existing secret when a URL is changed but a secret already exists", async () => {
    selectMock.mockReturnValue(
      selectChain([{ ...baseEvent, webhookUrl: "https://old.example.com", webhookSecret: "existing-secret" }]),
    );
    const chain = updateChain([{ ...baseEvent, webhookSecret: "existing-secret" }]);
    updateMock.mockReturnValue(chain);

    await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "https://new.example.com",
    });

    expect(chain.set).toHaveBeenCalledWith(
      expect.objectContaining({ webhookUrl: "https://new.example.com", webhookSecret: "existing-secret" }),
    );
  });

  it("returns not_found when the event doesn't exist in this organization", async () => {
    selectMock.mockReturnValue(selectChain([]));

    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "https://example.com/webhook",
    });

    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  // SSRF: an ADMIN-controlled destination URL is still an attacker-reachable surface (a
  // compromised/malicious admin, or a social-engineered one, could point this at an internal
  // service). Rejected at save-time so a bad URL never even reaches the database.
  it("rejects a non-https URL", async () => {
    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "http://example.com/webhook",
    });

    expect(result).toEqual({ ok: false, reason: "unsafe_url" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("rejects a URL whose hostname resolves to a private/loopback address", async () => {
    selectMock.mockReturnValue(selectChain([{ ...baseEvent, webhookUrl: null, webhookSecret: null }]));
    dnsLookupMock.mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);

    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "https://internal.example.com/webhook",
    });

    expect(result).toEqual({ ok: false, reason: "unsafe_url" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("rejects a URL with a literal private IPv4 address, without a DNS lookup", async () => {
    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: "https://10.0.0.5/webhook",
    });

    expect(result).toEqual({ ok: false, reason: "unsafe_url" });
    expect(dnsLookupMock).not.toHaveBeenCalled();
  });

  it("allows clearing the webhook URL (null) without any SSRF check", async () => {
    selectMock.mockReturnValue(
      selectChain([{ ...baseEvent, webhookUrl: "https://example.com", webhookSecret: "existing-secret" }]),
    );
    const chain = updateChain([{ ...baseEvent, webhookUrl: null }]);
    updateMock.mockReturnValue(chain);

    const result = await setEventWebhookUrl({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
      webhookUrl: null,
    });

    expect(result.ok).toBe(true);
    expect(dnsLookupMock).not.toHaveBeenCalled();
  });
});

describe("events service — regenerateEventWebhookSecret", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies a non-admin without updating anything", async () => {
    const result = await regenerateEventWebhookSecret({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "VIEWER",
    });

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("sets a fresh secret for ADMIN", async () => {
    const updated = { ...baseEvent, webhookSecret: "fresh-secret" };
    const chain = updateChain([updated]);
    updateMock.mockReturnValue(chain);

    const result = await regenerateEventWebhookSecret({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
    });

    expect(result).toEqual({ ok: true, event: updated });
    const setCall = chain.set.mock.calls[0][0];
    expect(typeof setCall.webhookSecret).toBe("string");
    expect(setCall.webhookSecret.length).toBeGreaterThan(20);
  });

  it("returns not_found when the event doesn't exist in this organization", async () => {
    updateMock.mockReturnValue(updateChain([]));

    const result = await regenerateEventWebhookSecret({
      id: "event-1",
      organizationId: "org-1",
      actorRole: "ADMIN",
    });

    expect(result).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("events service — notifyEventWebhook", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
    dnsLookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("does nothing when the event has no webhook configured", async () => {
    await notifyEventWebhook({ webhookUrl: null, webhookSecret: null }, "registration.created", { id: "reg-1" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("POSTs the payload with the secret header when a webhook is configured", async () => {
    await notifyEventWebhook(
      { webhookUrl: "https://example.com/webhook", webhookSecret: "my-secret" },
      "registration.created",
      { id: "reg-1" },
    );

    expect(global.fetch).toHaveBeenCalledWith(
      "https://example.com/webhook",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "x-webhook-secret": "my-secret" }),
        redirect: "manual",
      }),
    );
    const body = JSON.parse((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body).toMatchObject({ type: "registration.created", data: { id: "reg-1" } });
  });

  // SSRF defense-in-depth: re-checked at dispatch time (not just at save time) against DNS
  // rebinding — a hostname that resolved to a public IP when the admin saved it could resolve to
  // an internal one by the time this actually fires.
  it("does not fetch when the hostname now resolves to a private address (DNS rebinding)", async () => {
    dnsLookupMock.mockResolvedValue([{ address: "192.168.1.10", family: 4 }]);

    await notifyEventWebhook(
      { webhookUrl: "https://example.com/webhook", webhookSecret: "my-secret" },
      "registration.created",
      { id: "reg-1" },
    );

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("swallows a fetch failure instead of throwing (fire-and-forget)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("network down"));

    await expect(
      notifyEventWebhook({ webhookUrl: "https://example.com/webhook", webhookSecret: "s" }, "registration.created", {}),
    ).resolves.toBeUndefined();
  });

  it("lists only assigned events for Reception", async () => {
    selectMock.mockReturnValueOnce(selectChain([{ event: baseEvent }]));

    await expect(
      listAccessibleEvents({
        organizationId: "org-1",
        userId: "reception-1",
        role: "RECEPTION",
        includeArchived: true,
      }),
    ).resolves.toEqual([baseEvent]);
  });
});

describe("events service — unapproved registration cleanup", () => {
  const input = { registrationId: "registration-1", eventId: "event-1", organizationId: "org-1", actorId: "admin-1" };
  const registration = { id: input.registrationId, eventId: input.eventId, organizationId: input.organizationId,
    source: "public", status: "pending_review", reviewStatus: "new", firstApprovedAt: null, deletionProtected: false };
  beforeEach(() => {
    vi.resetAllMocks();
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ execute: txExecuteMock, select: txSelectMock, delete: txDeleteMock, update: txUpdateMock }),
    );
    txExecuteMock.mockResolvedValue([]);
    txDeleteMock.mockImplementation(() => txChain([]));
  });

  it.each(["pending_review", "rejected"])("silently deletes never-approved %s and attendees under event then registration locks", async (status) => {
    const locked = txChain([{ ...registration, status }]);
    txSelectMock.mockReturnValueOnce(locked).mockReturnValueOnce(txChain([{ id: "att-1", checkedInAt: null }]));
    await expect(deleteUnapprovedRegistration(input)).resolves.toEqual({ ok: true, registrationId: input.registrationId, attendeeCount: 1 });
    expect(locked.for).toHaveBeenCalledWith("update");
    expect(txExecuteMock.mock.invocationCallOrder[0]).toBeLessThan(txSelectMock.mock.invocationCallOrder[0]);
    expect(locked.where).toHaveBeenCalledWith(and(eq(eventRegistrations.id, input.registrationId), eq(eventRegistrations.eventId, input.eventId), eq(eventRegistrations.organizationId, input.organizationId)));
    expect(txDeleteMock.mock.calls.map(([table]) => table)).toEqual([eventAttendees, eventRegistrations]);
    const dialect = new PgDialect();
    const associationDelete = dialect.sqlToQuery(txExecuteMock.mock.calls[2][0]);
    expect(associationDelete.sql).toContain("delete from email_contact_events");
    expect(associationDelete.sql).toContain("attendee_id in");
    expect(associationDelete.params).toEqual([input.organizationId, input.eventId, input.registrationId]);
    const internalCleanup = dialect.sqlToQuery(txExecuteMock.mock.calls[3][0]);
    expect(internalCleanup.sql).toContain("delete from user_notifications");
    expect(internalCleanup.sql).toContain("type in ('registration_submitted', 'registration_review_blocked', 'registration_decision')");
    expect(internalCleanup.sql).toContain("subject_id in");
    expect(internalCleanup.sql).not.toContain("checklist_task_due");
    expect(internalCleanup.params).toEqual([input.organizationId, input.registrationId, input.registrationId]);
    const logCleanup = dialect.sqlToQuery(txExecuteMock.mock.calls[4][0]);
    expect(logCleanup.sql).toContain("delete from notification_log");
    expect(logCleanup.sql).toContain("subject_type = 'event_attendee'");
    expect(logCleanup.sql).toContain("'registration_waitlisted', 'registration_rejected'");
    expect(logCleanup.sql).not.toContain("winner_email");
    expect(logCleanup.params).toEqual([input.organizationId, input.registrationId, input.registrationId]);
    expect(txExecuteMock.mock.invocationCallOrder[4]).toBeLessThan(txDeleteMock.mock.invocationCallOrder[0]);
    const audit = dialect.sqlToQuery(txExecuteMock.mock.calls[5][0]);
    expect(audit.sql).toContain("insert into audit_logs");
    expect(audit.sql).not.toContain('"before"');
    expect(audit.params).toEqual([input.organizationId, input.actorId, input.eventId, input.registrationId,
      JSON.stringify({ operation: "registration_deleted", attendeeCount: 1 })]);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it.each([
    { firstApprovedAt: new Date(), status: "rejected" }, { deletionProtected: true },
    { status: "confirmed" }, { status: "checked_in" }, { reviewStatus: "approved" }, { source: "admin_added" },
  ])("protects registration history %j", async (changes) => {
    txSelectMock.mockReturnValueOnce(txChain([{ ...registration, ...changes }]));
    await expect(deleteUnapprovedRegistration(input)).resolves.toEqual({ ok: false, reason: "protected" });
    expect(txDeleteMock).not.toHaveBeenCalled();
  });

  it("returns not_found for absent or out-of-scope rows", async () => {
    txSelectMock.mockReturnValueOnce(txChain([]));
    await expect(deleteUnapprovedRegistration(input)).resolves.toEqual({ ok: false, reason: "not_found" });
    expect(txDeleteMock).not.toHaveBeenCalled();
  });

  it.each(["approval", "deletion"])("waits for the event lock before reading eligibility during %s", async (operation) => {
    let release!: () => void;
    txExecuteMock.mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }));
    txSelectMock.mockReturnValueOnce(txChain([]));
    const pending = operation === "approval"
      ? updateRegistrationReviewStatus({ ...input, reviewStatus: "approved", reviewedBy: input.actorId })
      : deleteUnapprovedRegistration(input);
    expect(txSelectMock).not.toHaveBeenCalled();
    release();
    await pending;
    expect(txSelectMock).toHaveBeenCalledOnce();
  });

  it("protects even an inactive checked-in attendee", async () => {
    txSelectMock.mockReturnValueOnce(txChain([registration])).mockReturnValueOnce(txChain([{ id: "att-1", checkedInAt: new Date(), isActive: false }]));
    await expect(deleteUnapprovedRegistration(input)).resolves.toEqual({ ok: false, reason: "protected" });
    expect(txDeleteMock).not.toHaveBeenCalled();
  });

  it("protects operational dependencies", async () => {
    txSelectMock.mockReturnValueOnce(txChain([registration])).mockReturnValueOnce(txChain([]));
    txExecuteMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ protected: true }]);
    await expect(deleteUnapprovedRegistration(input)).resolves.toEqual({ ok: false, reason: "protected" });
    expect(txDeleteMock).not.toHaveBeenCalled();
  });

  it("propagates audit failure to roll back the entire transaction", async () => {
    let rolledBack = false;
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) => {
      try { return await callback({ execute: txExecuteMock, select: txSelectMock, delete: txDeleteMock }); }
      catch (error) { rolledBack = true; throw error; }
    });
    txSelectMock.mockReturnValueOnce(txChain([registration])).mockReturnValueOnce(txChain([]));
    txExecuteMock.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("audit failed"));
    await expect(deleteUnapprovedRegistration(input)).rejects.toThrow("audit failed");
    expect(rolledBack).toBe(true);
    expect(txDeleteMock).toHaveBeenCalledTimes(2);
  });

  it.each([null, new Date("2026-10-01")])("sets first approval once and keeps it on rejection (%s)", async (firstApprovedAt) => {
    const reviewed = { ...registration, firstApprovedAt };
    const update = txChain([reviewed]);
    const locked = txChain([reviewed]);
    txSelectMock.mockReturnValueOnce(locked).mockReturnValueOnce(txChain([{ capacity: null }]))
      .mockReturnValueOnce(txChain([{ seats: 0 }])).mockReturnValueOnce(txChain([{ seats: 1 }]));
    txUpdateMock.mockReturnValue(update);
    await updateRegistrationReviewStatus({ ...input, reviewStatus: "approved", reviewedBy: input.actorId });
    expect(locked.for).toHaveBeenCalledWith("update");
    expect(update.set).toHaveBeenCalledWith(expect.objectContaining({ firstApprovedAt: firstApprovedAt ?? expect.any(Date) }));
    const approvedAt = firstApprovedAt ?? new Date();
    txSelectMock.mockReturnValueOnce(txChain([{ ...reviewed, firstApprovedAt: approvedAt }]));
    await updateRegistrationReviewStatus({ ...input, reviewStatus: "rejected", reviewedBy: input.actorId });
    expect(update.set).toHaveBeenLastCalledWith(expect.objectContaining({ firstApprovedAt: approvedAt }));
  });
});
