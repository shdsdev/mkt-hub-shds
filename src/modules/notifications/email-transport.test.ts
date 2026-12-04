import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/env", () => ({ env: { RESEND_API_KEY: "test", RESEND_FROM: "no-reply@example.test" } }));

import { sendViaMailpit, sendViaResend } from "./service";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Mailpit email transport", () => {
  it("sends the confirmation message to the local SMTP capture API", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    await expect(sendViaMailpit({
      to: "rh@empresa.com",
      subject: "Confirma tu solicitud",
      html: "<p>Confirmar</p>",
      baseUrl: "http://localhost:8025",
      fetcher,
    })).resolves.toEqual({ ok: true, messageId: "mailpit" });

    expect(fetcher).toHaveBeenCalledWith("http://localhost:8025/api/v1/send", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        From: { Email: "no-reply@example.test" },
        To: [{ Email: "rh@empresa.com" }],
        Subject: "Confirma tu solicitud",
        HTML: "<p>Confirmar</p>",
      }),
    }));
  });

  it("sends the Resend idempotency key only when provided", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);

    await expect(sendViaResend({
      to: "ana@empresa.com",
      subject: "Tus archivos de firma están listos",
      html: "<p>Adjuntos</p>",
      idempotencyKey: "signature-job-email:job-1",
    })).resolves.toEqual({ ok: true, messageId: "email-1" });

    expect(fetcher).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      headers: expect.objectContaining({ "Idempotency-Key": "signature-job-email:job-1" }),
    }));

    await sendViaResend({ to: "ana@empresa.com", subject: "Sin clave", html: "<p>Sin clave</p>" });
    expect(fetcher.mock.calls.at(-1)![1].headers).not.toHaveProperty("Idempotency-Key");
  });
});
