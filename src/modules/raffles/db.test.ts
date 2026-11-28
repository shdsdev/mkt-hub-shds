import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import {
  raffleStatus,
  raffleDrawMode,
  raffleWinnerPolicy,
  raffleDrawStatus,
  raffleAuditAction,
  raffles,
  rafflePrizes,
  raffleDraws,
  raffleAudit,
} from "./db";

describe("raffles schema", () => {
  it("defines the raffle, winner, draw, and audit enums", () => {
    expect(raffleStatus.enumValues).toEqual(["not_configured", "ready", "active", "finished", "paused"]);
    expect(raffleDrawMode.enumValues).toEqual(["manual", "automatic"]);
    expect(raffleWinnerPolicy.enumValues).toEqual(["include_winners", "exclude_winners"]);
    expect(raffleDrawStatus.enumValues).toEqual(["pending_reveal", "revealed", "claimed", "unclaimed", "invalidated"]);
    expect(raffleAuditAction.enumValues).toEqual([
      "draw",
      "reveal",
      "claim",
      "invalidate",
      "validate",
      "resend_request",
      "prize_change",
      "status_change",
    ]);
  });

  it("scopes every raffle table to an organization and preserves one raffle per event", () => {
    for (const table of [raffles, rafflePrizes, raffleDraws, raffleAudit]) {
      expect(table.organizationId.notNull).toBe(true);
    }
    const { indexes } = getTableConfig(raffles);
    expect(indexes.find((index) => index.config.name === "raffles_event_unique")?.config.unique).toBe(true);
  });

  it("keeps audit rows when a never-drawn prize is deleted", () => {
    const { foreignKeys } = getTableConfig(raffleAudit);
    const prizeForeignKey = foreignKeys.find((foreignKey) => foreignKey.reference().columns.some((column) => column.name === "prize_id"));

    expect(prizeForeignKey?.onDelete).toBe("set null");
  });

  it("stores draw eligibility and winner snapshots", () => {
    expect(raffleDraws.eligibleAttendeeIds.notNull).toBe(true);
    expect(raffleDraws.eligibleCount.notNull).toBe(true);
    expect(raffleDraws.attendeeName.notNull).toBe(true);
    expect(raffleDraws.attendeeEmail.notNull).toBe(true);
    expect(raffleDraws.attendeeCode.notNull).toBe(true);
    expect(raffleDraws.sendWinnerEmail.notNull).toBe(true);
    expect(raffleDraws.sendWinnerEmail.hasDefault).toBe(true);
    expect(raffles.sendWinnerEmail.notNull).toBe(true);
    expect(raffles.sendWinnerEmail.hasDefault).toBe(true);
    expect(raffles.requireCheckInForDraw.notNull).toBe(true);
    expect(raffles.requireCheckInForDraw.hasDefault).toBe(true);
  });

  it("defines positive quantity and bounded drawn quantity checks", () => {
    const { checks } = getTableConfig(rafflePrizes);
    expect(checks.map((check) => check.name)).toEqual([
      "raffle_prizes_quantity_positive",
      "raffle_prizes_drawn_quantity_valid",
    ]);
  });
});
