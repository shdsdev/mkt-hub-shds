export type {
  ExternalRequestLineStatus,
  ExternalRequestProduct,
  ExternalRequestRecord,
  ExternalRequestStatus,
  ExternalTrackingView,
} from "./external-request-repository";
import type { ExternalRequestProduct } from "./external-request-repository";

export type ExternalRequestDecisionAction =
  | "link_existing"
  | "confirm_new"
  | "approve"
  | "reject"
  | "request_correction";

export type ExternalRequestDeliveryDestination = "requester" | "collaborators" | "both";

export type ExternalRequestSettings = {
  enabled: boolean;
  verificationRequired: boolean;
  authorizedDomainsOnly: boolean;
  trackingEnabled: boolean;
  adminEmailNotifications: boolean;
  requesterEmailNotifications: boolean;
  collaboratorEmailNotifications: boolean;
  authorizedDomains: string[];
  availableProducts: ExternalRequestProduct[];
  defaultDeliveryDestination: ExternalRequestDeliveryDestination;
};
