import type {
  DisputeCase,
  DisputeRecommendation,
  DisputeRecommendationOutcome
} from "./types.ts";

export class DisputeHelper {
  recommend(dispute: DisputeCase): DisputeRecommendation {
    const evidence = dispute.evidence;
    const summary = [
      `Order ${dispute.orderReference}: ${dispute.reason.replaceAll("_", " ")} for ${dispute.amountMinor} ${dispute.currency}.`,
      `Tracking present: ${evidence.trackingPresent ? "yes" : "no"}; carrier delivered: ${evidence.carrierDelivered ? "yes" : "no"}.`,
      `Buyer photos: ${evidence.buyerPhotos}; seller photos: ${evidence.sellerPhotos}; seller proof: ${evidence.sellerProof ? "yes" : "no"}.`
    ];

    const missingEvidence: string[] = [];
    if (!evidence.trackingPresent) missingEvidence.push("tracking number");
    if (!evidence.sellerProof) missingEvidence.push("seller shipping proof");
    if (evidence.buyerPhotos === 0) missingEvidence.push("buyer photos");

    let recommendation: DisputeRecommendationOutcome;
    let confidence: "low" | "medium" | "high";
    const decisionRows: string[] = [];

    switch (dispute.reason) {
      case "not_received":
        if (evidence.trackingPresent && evidence.carrierDelivered) {
          recommendation = "release";
          confidence = "high";
          decisionRows.push("delivered with tracking; release unless the buyer proves non-receipt");
        } else if (!evidence.trackingPresent) {
          recommendation = "refund";
          confidence = "medium";
          decisionRows.push("no tracking; refund the buyer");
        } else {
          recommendation = "needs_human";
          confidence = "low";
          decisionRows.push("tracking present but delivery unconfirmed");
        }
        break;
      case "not_as_described":
        if (evidence.buyerPhotos > 0 && evidence.sellerProof) {
          recommendation = "partial_refund";
          confidence = "medium";
          decisionRows.push("buyer evidence plus seller proof; partial refund candidate");
        } else if (evidence.buyerPhotos > 0) {
          recommendation = "refund";
          confidence = "medium";
          decisionRows.push("buyer evidence without seller proof; refund candidate");
        } else {
          recommendation = "needs_human";
          confidence = "low";
          decisionRows.push("no buyer evidence");
        }
        break;
      case "broken":
        if (evidence.buyerPhotos > 0 && evidence.sellerPhotos > 0) {
          recommendation = "partial_refund";
          confidence = "medium";
          decisionRows.push("both sides provided photos; partial refund candidate");
        } else if (evidence.buyerPhotos > 0) {
          recommendation = "refund";
          confidence = "medium";
          decisionRows.push("buyer photos only; refund candidate");
        } else {
          recommendation = "needs_human";
          confidence = "low";
          decisionRows.push("no buyer evidence");
        }
        break;
      case "changed_mind":
        recommendation = "seller_policy";
        confidence = "low";
        decisionRows.push("apply the seller policy and consumer rights");
        break;
      default:
        recommendation = "needs_human";
        confidence = "low";
    }

    return {
      summary,
      missingEvidence,
      decisionRows,
      recommendation,
      confidence,
      decision: "recommendation_only",
      humanDecides: true
    };
  }
}
