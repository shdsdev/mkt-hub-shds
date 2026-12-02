import { describe, expect, it } from "vitest";
import {
  createExternalVerificationService,
  hashVerificationCode,
  normalizeEmail,
  isAuthorizedRequesterDomain,
} from "./external-request-verification";
import { defaultExternalRequestSettings } from "./external-request-settings";

describe("external requester verification", () => {
  it("normalizes email addresses before comparing domains", () => {
    expect(normalizeEmail("  RH@Empresa.COM ")).toBe("rh@empresa.com");
    expect(isAuthorizedRequesterDomain("rh@empresa.com", ["empresa.com"])).toBe(true);
    expect(isAuthorizedRequesterDomain("rh@otra.com", ["empresa.com"])).toBe(false);
  });

  it("hashes the verification code deterministically without exposing it", () => {
    expect(hashVerificationCode("123456")).toBe(hashVerificationCode("123456"));
    expect(hashVerificationCode("123456")).not.toBe("123456");
  });

  it("creates a bounded challenge and consumes it into a private session", async () => {
    const challenges: Array<Record<string, unknown>> = [];
    const sessions: Array<Record<string, unknown>> = [];
    let sentCode = "";
    const service = createExternalVerificationService({
      now: () => new Date("2026-12-02T12:00:00.000Z"),
      generateCode: () => "123456",
      generateToken: () => "tracking-session-token",
      repository: {
        createChallenge: async value => { challenges.push(value); },
        getLatestChallenge: async () => challenges.at(-1) as never,
        consumeChallenge: async () => undefined,
        createSession: async value => { sessions.push(value); },
      },
      sendCode: async (_email, code) => { sentCode = code; },
    });

    await service.requestCode("org", "rh@empresa.com", {
      ...defaultExternalRequestSettings("org"),
      authorizedDomains: ["empresa.com"],
    });
    expect(sentCode).toBe("123456");
    expect(challenges[0]).toMatchObject({ organizationId: "org", email: "rh@empresa.com", attempts: 0 });
    expect(challenges[0].codeHash).toBe(hashVerificationCode("123456"));

    const result = await service.verifyCode("org", "rh@empresa.com", "123456");
    expect(result).toEqual({ token: "tracking-session-token", email: "rh@empresa.com" });
    expect(sessions[0]).toMatchObject({ organizationId: "org", email: "rh@empresa.com" });
  });
});
