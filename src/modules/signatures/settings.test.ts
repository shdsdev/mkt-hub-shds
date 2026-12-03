import { describe, expect, it } from "vitest";
import { createSignatureSettingsService, type SignatureSettings } from "./settings";

const orgA = "22222222-2222-4222-8222-222222222222";
const orgB = "44444444-4444-4444-8444-444444444444";

function harness(initial: SignatureSettings[] = []) {
  const rows = new Map(initial.map(row => [row.organizationId, row]));
  return createSignatureSettingsService({
    async find(organizationId) { return rows.get(organizationId); },
    async upsert(row) { rows.set(row.organizationId, row); return row; },
  });
}

describe("signature settings", () => {
  it("returns local manual email defaults per organization", async () => {
    const settings = await harness().getSettings({ organizationId: orgA });
    expect(settings).toMatchObject({ organizationId: orgA, defaultDeliveryMode: "manual", defaultChannel: "email", maxBatchSize: 300 });
    expect(await harness().getSettings({ organizationId: orgB })).toMatchObject({ organizationId: orgB });
  });

  it("persists settings without leaking them across organizations", async () => {
    const service = harness();
    await service.updateSettings({ organizationId: orgA }, { defaultDeliveryMode: "automatic", defaultChannel: "email", maxBatchSize: 50 });
    expect(await service.getSettings({ organizationId: orgA })).toMatchObject({ defaultDeliveryMode: "automatic", maxBatchSize: 50 });
    expect(await service.getSettings({ organizationId: orgB })).toMatchObject({ defaultDeliveryMode: "manual", maxBatchSize: 300 });
  });

  it("rejects invalid batch sizes and automatic WhatsApp delivery", async () => {
    const service = harness();
    await expect(service.updateSettings({ organizationId: orgA }, { defaultDeliveryMode: "manual", defaultChannel: "email", maxBatchSize: 0 }))
      .rejects.toThrow("El lote máximo debe estar entre 1 y 10000.");
    await expect(service.updateSettings({ organizationId: orgA }, { defaultDeliveryMode: "automatic", defaultChannel: "whatsapp", maxBatchSize: 10 }))
      .rejects.toThrow("La entrega automática local solo admite email.");
  });
});
