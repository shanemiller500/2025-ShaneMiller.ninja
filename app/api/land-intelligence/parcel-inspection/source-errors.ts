import type { InspectionIssue } from "@/app/land-intelligence/parcel-inspection";
/** Keep useful provider diagnostics without exposing server stacks or response bodies. */
export function inspectionIssue(error: unknown): InspectionIssue {
  const e = error as { message?: string; name?: string; code?: string; cause?: { code?: string }; httpStatus?: number; retryAfter?: string } | null;
  const network = e?.cause?.code || e?.code || "";
  const httpStatus = e?.httpStatus;
  if (/CERT_|CERTIFICATE|UNABLE_TO_VERIFY|SELF_SIGNED/i.test(network)) return { code: "source_certificate_error", message: `The source HTTPS certificate could not be verified (${network}). The provider must fix its certificate before data can load safely.`, retryable: false };
  if (network === "ECONNRESET") return { code: "network_econnreset", message: "The source connection closed before data returned. You can retry this check.", retryable: true };
  const message = (e?.message || "The source request failed.").replace(/<[^>]*>/g, "").slice(0, 300);
  if (["EACCES", "EPERM"].includes(network)) return { code: "execution_access_denied", message: "This execution environment denied the source connection.", retryable: false };
  if ([401, 403, 498, 499].includes(httpStatus ?? 0)) return { code: "access_restricted", message, httpStatus, retryable: false };
  if (httpStatus === 429) return { code: "rate_limited", message: "The provider rate-limited this request. Wait before trying again.", httpStatus, retryable: true, retryAfter: e?.retryAfter };
  if (e?.name === "TimeoutError" || /timeout|timed out/i.test(message)) return { code: "timeout", message: "The source did not respond within the request time limit.", retryable: true };
  return { code: httpStatus ? `http_${httpStatus}` : network ? `network_${network.toLowerCase()}` : "source_request_failed", message: network ? `${message} (${network})` : message, httpStatus, retryAfter: e?.retryAfter, retryable: !httpStatus || httpStatus >= 500 || [408, 425].includes(httpStatus) };
}
