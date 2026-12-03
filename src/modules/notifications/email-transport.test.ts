import { describe, expect, it, vi } from "vitest";

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/env", () => ({ env: { RESEND_API_KEY: "test", RESEND_FROM: "no-reply@example.test" } }));

import { sendViaMailpit } from "./service";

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
});
