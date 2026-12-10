// Dialogue is not evidence submission. No semantic rubric/fallback policy has been approved.
// Neither a valid model response nor a service outage may produce a passing assessment.
export function evaluateDialogueEvidence() {
  return {
    assessment: "UNASSESSABLE" as const,
    needsReview: true,
    rubricApplied: false,
    reason: "SEMANTIC_EVALUATOR_NOT_APPROVED",
  };
}
