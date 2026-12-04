import { describe, expect, it } from "vitest";
import { buildSignatureDeliveryEmail, signatureDeliveryIdempotencyKey } from "./signature-delivery";

const signatureBytes = Buffer.from("signature-png");
const profileBytes = Buffer.from("profile-png");

describe("signature delivery email", () => {
  it("builds one email with every requested product attached", () => {
    const email = buildSignatureDeliveryEmail({
      collaboratorName: "Ana López",
      companyName: "Shades de México",
      products: ["signature", "profile"],
      attachments: [
        { filename: "ana-lopez-firma.png", bytes: signatureBytes },
        { filename: "ana-lopez-perfil.png", bytes: profileBytes },
      ],
    });

    expect(email.subject).toBe("Tus archivos de firma están listos");
    expect(email.html).toContain("Ana López");
    expect(email.html).toContain("Shades de México");
    expect(email.html).toContain("Firma y Perfil");
    expect(email.attachments).toEqual([
      { content: signatureBytes.toString("base64"), filename: "ana-lopez-firma.png", content_type: "image/png" },
      { content: profileBytes.toString("base64"), filename: "ana-lopez-perfil.png", content_type: "image/png" },
    ]);
  });

  it("escapes collaborator and company names in the HTML body", () => {
    const email = buildSignatureDeliveryEmail({
      collaboratorName: "<Ana>",
      companyName: "A & B",
      products: ["signature"],
      attachments: [{ filename: "firma.png", bytes: signatureBytes }],
    });
    expect(email.html).toContain("&lt;Ana&gt;");
    expect(email.html).toContain("A &amp; B");
    expect(email.html).not.toContain("<Ana>");
  });
});

describe("signature delivery idempotency", () => {
  it("is stable for the same job and collaborator and different across collaborators", () => {
    const first = signatureDeliveryIdempotencyKey("job-1", "person-1");
    expect(signatureDeliveryIdempotencyKey("job-1", "person-1")).toBe(first);
    expect(signatureDeliveryIdempotencyKey("job-1", "person-2")).not.toBe(first);
    expect(signatureDeliveryIdempotencyKey("job-2", "person-1")).not.toBe(first);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
