import type {
  DocumentQuality,
  KycCheck,
  KycCheckInput,
  KycPrecheckResult
} from "./types.ts";

const qualityCheck = (
  name: string,
  quality: DocumentQuality
): KycCheck => {
  if (quality === "good") {
    return { name, status: "pass", reason: "clear and readable" };
  }
  return {
    name,
    status: "fail",
    reason:
      quality === "blurry"
        ? "the image is blurry"
        : quality === "glare"
          ? "glare hides part of the document"
          : "the document is cropped"
  };
};

export class KycPrecheck {
  check(input: KycCheckInput): KycPrecheckResult {
    const checks: KycCheck[] = [
      {
        name: "document type",
        status: input.documentType === "unknown" ? "fail" : "pass",
        reason:
          input.documentType === "unknown"
            ? "the document type is not recognised"
            : `${input.documentType} accepted`
      },
      qualityCheck("ID front", input.idFrontQuality),
      qualityCheck("ID back", input.idBackQuality),
      qualityCheck("selfie", input.selfieQuality),
      {
        name: "name on ID",
        status: input.nameMatchesId ? "pass" : "fail",
        reason: input.nameMatchesId ? "matches" : "does not match the declared name"
      },
      {
        name: "name on RIB",
        status: input.nameMatchesRib ? "pass" : "fail",
        reason: input.nameMatchesRib ? "matches" : "does not match the ID holder"
      },
      {
        name: "ID expiry",
        status: input.idExpiryValid ? "pass" : "fail",
        reason: input.idExpiryValid ? "valid" : "expired or unreadable"
      }
    ];

    const hasFail = checks.some((check) => check.status === "fail");
    const hasDoubt = checks.some((check) => check.status === "doubt");

    return {
      checks,
      recommendation: hasFail ? "retake" : hasDoubt ? "review" : "likely_approve",
      humanDecides: true,
      readsImages: false
    };
  }
}
