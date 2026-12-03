import { describe, expect, it } from "vitest";
import { createLocalDelivery } from "./delivery";

describe("local signature delivery", () => {
  it("creates a deterministic local receipt without calling a provider", async () => {
    const receipt = await createLocalDelivery({
      idempotencyKey: "delivery-1",
      recipient: "ana@example.invalid",
      subject: "Firma corporativa",
      artifactNames: ["ana-firma.png"],
    });

    expect(receipt.status).toBe("submitted");
    expect(receipt.providerMessageId).toMatch(/^local-[a-f0-9]{16}$/);
    expect(await createLocalDelivery({
      idempotencyKey: "delivery-1",
      recipient: "ana@example.invalid",
      subject: "Firma corporativa",
      artifactNames: ["ana-firma.png"],
    })).toEqual(receipt);
  });
});
