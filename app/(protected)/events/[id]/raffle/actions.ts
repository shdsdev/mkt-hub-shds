"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/modules/auth";
import { canAccessEvent } from "@/modules/events";
import { isActive } from "@/modules/users";
import {
  confirmDrawAndNotify,
  createPrize,
  deletePrize,
  drawPrizeUnit,
  drawNextRafflePrize,
  increasePrizeQuantity,
  decreasePrizeQuantity,
  invalidateDraw,
  revealDraw,
  rotateRaffleStageToken,
  updateRaffleStageTheme,
  updateRaffleDrawMode,
  updatePrize,
  updateRaffleEmailSetting,
  updateRaffleCheckInRequirement,
} from "@/modules/raffles";
import { normalizeRaffleStageTheme } from "@/lib/raffle-stage-theme";

export type RaffleActionState = { error?: string; success?: string; warning?: string; stageUrl?: string };

const uuid = z.string().uuid();
const eventFields = z.object({ eventId: uuid });
const prizeBase = eventFields.extend({ raffleId: uuid });
const optionalText = z.string().trim().max(5000).optional().or(z.literal(""));
const winnerPolicy = z.enum(["include_winners", "exclude_winners"]);

function value(formData: FormData, key: string) {
  return formData.get(key) ?? undefined;
}

function csv(formData: FormData, key: string) {
  const raw = String(formData.get(key) ?? "");
  if (!raw || raw.trim() === "all") return undefined;
  const values = raw.split(",").map((item) => item.trim()).filter(Boolean);
  return values.length ? values : undefined;
}

function filterValue(formData: FormData, key: string) {
  const raw = String(value(formData, key) ?? "").trim();
  return raw && raw !== "all" ? raw : undefined;
}

async function requireRaffleAdmin(eventId: string) {
  const user = await getCurrentUser();
  if (!user || !isActive(user.profile)) return undefined;
  if (!(await canAccessEvent({ userId: user.id, organizationId: user.profile.organizationId, role: user.profile.role, eventId, capability: "raffle" }))) return undefined;
  return user;
}

function route(eventId: string) {
  return `/events/${eventId}/raffle`;
}

function failure(error: unknown): RaffleActionState {
  const messages: Record<string, string> = {
    "No eligible attendees": "No hay asistentes elegibles con los filtros seleccionados.",
    "Quantity decrease must be positive": "La cantidad a quitar debe ser mayor que cero.",
    "Prize quantity cannot be lower than drawn units": "No puedes quitar unidades que ya fueron sorteadas.",
    "Prize quantity must be positive": "El premio debe conservar al menos una unidad.",
    "Quantity increase must be positive": "La cantidad a agregar debe ser mayor que cero.",
    "Prize has draw history": "No puedes eliminar un premio que ya tiene historial de sorteos.",
    "Prize email setting cannot change while a draw is pending": "No puedes cambiar el correo mientras haya un resultado pendiente de resolver.",
    "Raffle not found": "No se encontró el sorteo.",
    "Raffle changed concurrently": "El sorteo cambió mientras guardabas. Actualiza la página e inténtalo de nuevo.",
    "Event not found": "No se encontró el evento.",
    "Raffle could not be created": "No se pudo crear la configuración del sorteo.",
    "Prize not found": "No se encontró el premio.",
    "Prize changed concurrently": "El premio cambió mientras guardabas. Actualiza la página e inténtalo de nuevo.",
    "Draw mode changed. Refresh the raffle panel and try again.": "El modo de sorteo cambió. Actualiza la sección e inténtalo de nuevo.",
    "Raffle is paused": "El sorteo está pausado.",
    "Prize is paused": "El premio está pausado.",
    "Prize is exhausted": "Este premio ya no tiene unidades disponibles.",
    "Prize was exhausted concurrently": "La última unidad del premio acaba de ser sorteada.",
    "Previous draw must be confirmed": "Primero debes confirmar o invalidar el resultado anterior.",
    "No prizes available": "No hay premios disponibles para sortear.",
    "Draw not found": "No se encontró el resultado.",
    "Draw changed concurrently": "El resultado cambió mientras guardabas. Actualiza la página e inténtalo de nuevo.",
    "Draw cannot be claimed": "Este resultado no puede marcarse como entregado.",
    "Draw cannot be confirmed": "Este resultado no puede confirmarse.",
    "Claim deadline has passed": "La fecha límite para reclamar este premio ya venció.",
    "Winner email disabled for this draw": "El correo para este ganador está desactivado.",
  };
  const rawMessage = error instanceof Error ? error.message : "";
  return { error: messages[rawMessage] ?? "No se pudo completar la operación. Inténtalo de nuevo." };
}

export async function createPrizeAction(_state: RaffleActionState, formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({
    name: z.string().trim().min(1).max(255),
    quantity: z.coerce.number().int().min(1),
    instructions: optionalText,
    claimDeadlineAt: z.string().optional().transform((input) => input ? new Date(input) : null),
    fulfillmentContact: optionalText,
    conditions: optionalText,
    winnerPolicy: winnerPolicy.default("exclude_winners"),
  }).safeParse({
    eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), name: value(formData, "name"),
    quantity: value(formData, "quantity"), instructions: value(formData, "instructions"),
    claimDeadlineAt: value(formData, "claimDeadlineAt"), fulfillmentContact: value(formData, "fulfillmentContact"),
    conditions: value(formData, "conditions"), winnerPolicy: value(formData, "winnerPolicy") || undefined,
  });
  if (!parsed.success || (parsed.data.claimDeadlineAt && Number.isNaN(parsed.data.claimDeadlineAt.getTime()))) return { error: "Revisa la configuración del premio." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await createPrize({ ...parsed.data, actorUserId: user.id, actorEmail: user.email, organizationId: user.profile.organizationId, instructions: parsed.data.instructions || null, fulfillmentContact: parsed.data.fulfillmentContact || null, conditions: parsed.data.conditions || null });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Premio agregado." };
  } catch (error) { return failure(error); }
}

export async function togglePrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({ prizeId: uuid, status: z.enum(["ready", "active", "paused", "finished"]) }).safeParse({ eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), prizeId: value(formData, "prizeId"), status: value(formData, "status") });
  if (!parsed.success) return { error: "Premio inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await updatePrize({ ...parsed.data, organizationId: user.profile.organizationId, actorUserId: user.id, actorEmail: user.email, changes: { status: parsed.data.status } });
    revalidatePath(route(parsed.data.eventId));
    return { success: parsed.data.status === "paused" ? "Premio pausado." : "Premio reanudado." };
  } catch (error) { return failure(error); }
}

export async function deletePrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({ prizeId: uuid, confirmation: z.literal("delete") }).safeParse({ eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), prizeId: value(formData, "prizeId"), confirmation: value(formData, "confirmation") });
  if (!parsed.success) return { error: "Confirma que deseas eliminar este premio." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await deletePrize({ eventId: parsed.data.eventId, raffleId: parsed.data.raffleId, prizeId: parsed.data.prizeId, organizationId: user.profile.organizationId, actor: { userId: user.id, email: user.email } });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Premio eliminado." };
  } catch (error) { return failure(error); }
}

export async function updateRaffleEmailAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.pick({ eventId: true, raffleId: true }).extend({ sendWinnerEmail: z.enum(["true", "false"]).transform((value) => value === "true") }).safeParse({ eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), sendWinnerEmail: value(formData, "sendWinnerEmail") });
  if (!parsed.success) return { error: "Configuración de correo inválida." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await updateRaffleEmailSetting({ ...parsed.data, organizationId: user.profile.organizationId, actor: { userId: user.id, email: user.email } });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Configuración de correo actualizada." };
  } catch (error) { return failure(error); }
}

export async function updateRaffleCheckInAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.pick({ eventId: true, raffleId: true }).extend({
    requireCheckInForDraw: z.enum(["true", "false"]).transform((value) => value === "true"),
  }).safeParse({
    eventId: value(formData, "eventId"),
    raffleId: value(formData, "raffleId"),
    requireCheckInForDraw: value(formData, "requireCheckInForDraw"),
  });
  if (!parsed.success) return { error: "Configuración de presencia inválida." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await updateRaffleCheckInRequirement({
      ...parsed.data,
      organizationId: user.profile.organizationId,
      actor: { userId: user.id, email: user.email },
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Configuración de presencia actualizada." };
  } catch (error) {
    return failure(error);
  }
}

export async function increasePrizeQuantityAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({ prizeId: uuid, amount: z.coerce.number().int().min(1) }).safeParse({ eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), prizeId: value(formData, "prizeId"), amount: value(formData, "amount") });
  if (!parsed.success) return { error: "Indica una cantidad válida." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await increasePrizeQuantity({ ...parsed.data, organizationId: user.profile.organizationId, actorUserId: user.id, actorEmail: user.email });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Cantidad actualizada." };
  } catch (error) { return failure(error); }
}

export async function decreasePrizeQuantityAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({ prizeId: uuid, amount: z.coerce.number().int().min(1) }).safeParse({ eventId: value(formData, "eventId"), raffleId: value(formData, "raffleId"), prizeId: value(formData, "prizeId"), amount: value(formData, "amount") });
  if (!parsed.success) return { error: "Indica una cantidad válida." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await decreasePrizeQuantity({ ...parsed.data, organizationId: user.profile.organizationId, actorUserId: user.id, actorEmail: user.email });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Cantidad actualizada." };
  } catch (error) { return failure(error); }
}

export async function drawPrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({ prizeId: uuid, idempotencyKey: z.string().uuid().optional() }).safeParse({ eventId: value(formData, "eventId"), prizeId: value(formData, "prizeId"), idempotencyKey: value(formData, "idempotencyKey") || undefined });
  if (!parsed.success) return { error: "No se pudo iniciar el sorteo." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await drawPrizeUnit({ eventId: parsed.data.eventId, prizeId: parsed.data.prizeId, organizationId: user.profile.organizationId, actor: { userId: user.id, email: user.email }, idempotencyKey: parsed.data.idempotencyKey ?? crypto.randomUUID(), requiredDrawMode: "manual", filters: { occupation: filterValue(formData, "occupation"), clientBrands: csv(formData, "clientBrands"), interests: csv(formData, "interests") } });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Ganador sorteado. Revela el resultado para continuar." };
  } catch (error) { return failure(error); }
}

export async function drawNextPrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({ idempotencyKey: z.string().uuid().optional() }).safeParse({ eventId: value(formData, "eventId"), idempotencyKey: value(formData, "idempotencyKey") || undefined });
  if (!parsed.success) return { error: "No se pudo iniciar el sorteo." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await drawNextRafflePrize({
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      actor: { userId: user.id, email: user.email },
      idempotencyKey: parsed.data.idempotencyKey ?? crypto.randomUUID(),
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Siguiente premio sorteado. Revela el resultado para continuar." };
  } catch (error) { return failure(error); }
}

export async function confirmAndDrawNextPrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({ drawId: uuid, idempotencyKey: z.string().uuid().optional() }).safeParse({
    eventId: value(formData, "eventId"),
    drawId: value(formData, "drawId"),
    idempotencyKey: value(formData, "idempotencyKey") || undefined,
  });
  if (!parsed.success) return { error: "Resultado inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };

  try {
    await confirmDrawAndNotify({
      drawId: parsed.data.drawId,
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      actor: { userId: user.id, email: user.email },
      allowExpiredDeadline: true,
    });
    try {
      await drawNextRafflePrize({
        eventId: parsed.data.eventId,
        organizationId: user.profile.organizationId,
        actor: { userId: user.id, email: user.email },
        idempotencyKey: parsed.data.idempotencyKey ?? crypto.randomUUID(),
      });
    } catch (error) {
      if (error instanceof Error && error.message === "No prizes available") {
        revalidatePath(route(parsed.data.eventId));
        return { success: "Ganador confirmado. No quedan premios pendientes." };
      }
      throw error;
    }
    revalidatePath(route(parsed.data.eventId));
    return { success: "Ganador confirmado. Siguiente premio sorteado." };
  } catch (error) {
    return failure(error);
  }
}

export async function invalidateAndDrawPrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({
    drawId: uuid,
    prizeId: uuid,
    resolution: z.literal("absence"),
    idempotencyKey: z.string().uuid().optional(),
  }).safeParse({
    eventId: value(formData, "eventId"),
    drawId: value(formData, "drawId"),
    prizeId: value(formData, "prizeId"),
    resolution: value(formData, "resolution"),
    idempotencyKey: value(formData, "idempotencyKey") || undefined,
  });
  if (!parsed.success) return { error: "Resultado inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };

  try {
    await invalidateDraw({
      drawId: parsed.data.drawId,
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      actor: { userId: user.id, email: user.email },
      reason: parsed.data.resolution,
    });
    await drawPrizeUnit({
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      prizeId: parsed.data.prizeId,
      actor: { userId: user.id, email: user.email },
      idempotencyKey: parsed.data.idempotencyKey ?? crypto.randomUUID(),
      requiredDrawMode: "manual",
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Participante descartado. Nuevo ganador sorteado." };
  } catch (error) {
    return failure(error);
  }
}

export async function confirmAndDrawPrizeAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({
    drawId: uuid,
    prizeId: uuid,
    idempotencyKey: z.string().uuid().optional(),
  }).safeParse({
    eventId: value(formData, "eventId"),
    drawId: value(formData, "drawId"),
    prizeId: value(formData, "prizeId"),
    idempotencyKey: value(formData, "idempotencyKey") || undefined,
  });
  if (!parsed.success) return { error: "Resultado inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };

  try {
    await confirmDrawAndNotify({
      drawId: parsed.data.drawId,
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      actor: { userId: user.id, email: user.email },
      allowExpiredDeadline: true,
    });
    await drawPrizeUnit({
      eventId: parsed.data.eventId,
      organizationId: user.profile.organizationId,
      prizeId: parsed.data.prizeId,
      actor: { userId: user.id, email: user.email },
      idempotencyKey: parsed.data.idempotencyKey ?? crypto.randomUUID(),
      requiredDrawMode: "manual",
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Ganador confirmado. Nueva unidad sorteada." };
  } catch (error) {
    return failure(error);
  }
}

export async function updateRaffleDrawModeAction(_state: RaffleActionState, formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({ drawMode: z.enum(["manual", "automatic"]) }).safeParse({
    eventId: value(formData, "eventId"),
    raffleId: value(formData, "raffleId"),
    drawMode: value(formData, "drawMode"),
  });
  if (!parsed.success) return { error: "Selecciona un modo de sorteo válido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await updateRaffleDrawMode({
      eventId: parsed.data.eventId,
      raffleId: parsed.data.raffleId,
      organizationId: user.profile.organizationId,
      drawMode: parsed.data.drawMode,
      actor: { userId: user.id, email: user.email },
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Modo de sorteo actualizado." };
  } catch (error) { return failure(error); }
}

export async function rotateRaffleStageTokenAction(_state: RaffleActionState, formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.safeParse({ eventId: value(formData, "eventId") });
  if (!parsed.success) return { error: "Evento inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    const { token } = await rotateRaffleStageToken(parsed.data.eventId, user.profile.organizationId);
    return { success: "Enlace de escenario generado.", stageUrl: new URL(`/events/${parsed.data.eventId}/raffle/${token}`, process.env.NEXT_PUBLIC_APP_ORIGIN ?? "http://localhost:3000").toString() };
  } catch (error) { return failure(error); }
}

export async function updateRaffleStageThemeAction(_state: RaffleActionState, formData: FormData): Promise<RaffleActionState> {
  const parsed = prizeBase.extend({
    stageBackgroundColor: z.string().regex(/^#[0-9a-f]{6}$/i),
    stageAccentColor: z.string().regex(/^#[0-9a-f]{6}$/i),
    stageLogoUrl: z.string().trim().max(1000).optional().or(z.literal("")),
  }).safeParse({
    eventId: value(formData, "eventId"),
    raffleId: value(formData, "raffleId"),
    stageBackgroundColor: value(formData, "stageBackgroundColor"),
    stageAccentColor: value(formData, "stageAccentColor"),
    stageLogoUrl: value(formData, "stageLogoUrl"),
  });
  if (!parsed.success) return { error: "Revisa los colores del escenario." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    const theme = normalizeRaffleStageTheme(parsed.data);
    await updateRaffleStageTheme({
      eventId: parsed.data.eventId,
      raffleId: parsed.data.raffleId,
      organizationId: user.profile.organizationId,
      stageBackgroundColor: theme.backgroundColor,
      stageAccentColor: theme.accentColor,
      stageLogoUrl: theme.logoUrl,
    });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Tema del escenario actualizado." };
  } catch (error) { return failure(error); }
}

async function drawMutation(formData: FormData, operation: "reveal" | "claim"): Promise<RaffleActionState> {
  const parsed = eventFields.extend({ drawId: uuid }).safeParse({ eventId: value(formData, "eventId"), drawId: value(formData, "drawId") });
  if (!parsed.success) return { error: "Sorteo inválido." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  const input = { drawId: parsed.data.drawId, eventId: parsed.data.eventId, organizationId: user.profile.organizationId, actor: { userId: user.id, email: user.email } };
  try {
    const result = operation === "reveal" ? await revealDraw(input) : await confirmDrawAndNotify({ ...input, allowExpiredDeadline: true });
    revalidatePath(route(parsed.data.eventId));
    if (operation === "reveal") return { success: "Resultado revelado." };
    if ("emailStatus" in result && result.emailStatus === "disabled") return { success: "Ganador confirmado. No se envió correo." };
    if ("emailStatus" in result && result.emailStatus === "failed") return { success: "Ganador confirmado. El correo quedó pendiente de reenvío." };
    return { success: "Premio marcado como entregado." };
  } catch (error) { return failure(error); }
}

export async function revealDrawAction(formData: FormData) { return drawMutation(formData, "reveal"); }
export async function claimDrawAction(formData: FormData) { return drawMutation(formData, "claim"); }

export async function invalidateDrawAction(formData: FormData): Promise<RaffleActionState> {
  const parsed = eventFields.extend({ drawId: uuid, resolution: z.enum(["absence", "operational_error"]), reason: z.string().trim().max(1000).optional() }).safeParse({ eventId: value(formData, "eventId"), drawId: value(formData, "drawId"), resolution: value(formData, "resolution"), reason: value(formData, "reason") || undefined });
  if (!parsed.success) return { error: "Indica el motivo de la invalidación." };
  const user = await requireRaffleAdmin(parsed.data.eventId);
  if (!user) return { error: "No tienes permiso para administrar este sorteo." };
  try {
    await invalidateDraw({ drawId: parsed.data.drawId, eventId: parsed.data.eventId, organizationId: user.profile.organizationId, actor: { userId: user.id, email: user.email }, reason: parsed.data.resolution });
    revalidatePath(route(parsed.data.eventId));
    return { success: "Resultado invalidado y cantidad liberada." };
  } catch (error) { return failure(error); }
}
