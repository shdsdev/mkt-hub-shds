import { describe, expect, it } from "vitest";
import {
  createExternalRequestSettingsService,
  defaultExternalRequestSettings,
  validateExternalRequestSettings,
} from "./external-request-settings";

describe("external request settings", () => {
  it("defaults verification, domain restriction, tracking, and notices to enabled", () => {
    expect(defaultExternalRequestSettings("org")).toMatchObject({
      organizationId: "org",
      enabled: true,
      verificationRequired: true,
      authorizedDomainsOnly: true,
      trackingEnabled: true,
      adminEmailNotifications: true,
      requesterEmailNotifications: true,
      collaboratorEmailNotifications: true,
      defaultDeliveryDestination: "requester",
    });
  });

  it("normalizes domains and rejects unsupported products", () => {
    expect(validateExternalRequestSettings({
      enabled: true,
      verificationRequired: true,
      authorizedDomainsOnly: true,
      trackingEnabled: true,
      adminEmailNotifications: true,
      requesterEmailNotifications: true,
      collaboratorEmailNotifications: true,
      authorizedDomains: [" Empresa.COM ", "empresa.com"],
      availableProducts: ["signature"],
      defaultDeliveryDestination: "both",
    }).authorizedDomains).toEqual(["empresa.com"]);

    expect(() => validateExternalRequestSettings({
      enabled: true,
      verificationRequired: true,
      authorizedDomainsOnly: true,
      trackingEnabled: true,
      adminEmailNotifications: true,
      requesterEmailNotifications: true,
      collaboratorEmailNotifications: true,
      authorizedDomains: [],
      availableProducts: ["video"],
      defaultDeliveryDestination: "requester",
    })).toThrow("Producto no disponible");
  });

  it("returns defaults and persists validated organization settings", async () => {
    let stored: ReturnType<typeof defaultExternalRequestSettings> | undefined;
    const service = createExternalRequestSettingsService({
      find: async () => stored,
      upsert: async value => {
        stored = { ...value, organizationId: "org" };
        return stored;
      },
    });

    expect(await service.getSettings("org")).toMatchObject({ enabled: true, defaultDeliveryDestination: "requester" });
    const saved = await service.updateSettings("org", {
      ...defaultExternalRequestSettings("org"),
      enabled: false,
      defaultDeliveryDestination: "both",
    });
    expect(saved).toMatchObject({ organizationId: "org", enabled: false, defaultDeliveryDestination: "both" });
  });
});
