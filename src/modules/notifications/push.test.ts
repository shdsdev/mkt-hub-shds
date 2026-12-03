import { describe, expect, it, vi } from "vitest";

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    VAPID_SUBJECT: "",
    NEXT_PUBLIC_APP_ORIGIN: "http://localhost:3000",
  },
}));

import { buildBrowserPushPayload } from "./push";

describe("browser push notifications", () => {
  it("builds a notification payload with a direct destination", () => {
    expect(buildBrowserPushPayload({
      title: "Nueva solicitud de firma",
      body: "Javier Enriquez envió una nueva solicitud de firma.",
      href: "/utilities/signatures/requests",
    })).toEqual({
      title: "Nueva solicitud de firma",
      body: "Javier Enriquez envió una nueva solicitud de firma.",
      href: "/utilities/signatures/requests",
    });
  });
});
