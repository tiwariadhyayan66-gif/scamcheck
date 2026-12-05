import { analyzeRules, ruleVerdict } from "@/lib/rules";
import type { AnalysisResult, Flag, GeminiResult, RuleResult, RuleVerdict, ScamType } from "@/lib/types";

const rank: Record<"safe" | "suspicious" | "scam", number> = {
  safe: 0,
  suspicious: 1,
  scam: 2,
};

function mergeFlags(ruleFlags: Flag[], modelFlags: Flag[]): Flag[] {
  const result: Flag[] = [];
  const keys = new Set<string>();
  for (const flag of [...ruleFlags, ...modelFlags]) {
    const key = `${flag.label.trim().toLowerCase()}|${flag.detail.trim().toLowerCase()}`;
    if (keys.has(key)) continue;
    keys.add(key);
    result.push({ label: flag.label.trim(), detail: flag.detail.trim() });
  }
  return result;
}

function fallbackRealityCheck(scamType: ScamType): string {
  switch (scamType) {
    case "Digital Arrest":
    case "Fake Police/CBI":
      return "Real police and CBI do not arrest people over video calls or ask them to pay to settle a case.";
    case "KYC/Bank":
      return "Banks never ask you to share an OTP, PIN, or CVV. Use your bank's official app or the number on your card.";
    case "Courier/Parcel":
      return "Couriers do not ask you to pay to avoid legal action. Check a parcel using the courier's official website.";
    case "Job Offer":
      return "Real jobs do not ask you to pay a registration fee before you can start work.";
    case "Investment":
      return "No investment can promise guaranteed returns. Check with a trusted adult before sending money.";
    case "Utility Bill":
      return "Check a power bill using your provider's official app or phone number, not a link in a threat.";
    case "Fake Website/Link":
      return "Open the company's official website yourself. Do not use a shortened link to update bank details.";
    case "Family Emergency/Voice Clone":
      return "Call your family member on a number you already know before sending money.";
    default:
      return "Real organizations do not ask you to share an OTP, PIN, or password over a call or message.";
  }
}

export function mergeAnalysis(rules: RuleResult, model: GeminiResult): AnalysisResult {
  const baseVerdict = ruleVerdict(rules.score);
  let verdict = model.verdict;

  if (baseVerdict !== "unknown" && rank[baseVerdict] > rank[model.verdict]) verdict = baseVerdict;

  const confidentSafeException =
    model.verdict === "safe" && model.confidence >= 85 && rules.score < 30 && !rules.hasSuspiciousUrl;
  if (confidentSafeException) verdict = "safe";
  else if (baseVerdict === "scam") verdict = "scam";
  else if (baseVerdict === "suspicious" && verdict === "safe") verdict = "suspicious";

  const scamType: ScamType =
    model.scamType !== "None" ? model.scamType : rules.suspectedType ?? "None";

  return {
    ...model,
    verdict,
    scamType: verdict === "safe" && scamType === "None" ? "None" : scamType,
    confidence: Math.max(model.confidence, baseVerdict === "scam" ? Math.min(96, rules.score) : model.confidence),
    redFlags: mergeFlags(rules.flags, model.redFlags),
    containsSensitiveData: rules.containsSensitiveData || model.containsSensitiveData,
    degraded: false,
  };
}

export function fallbackAnalysis(rules: RuleResult): AnalysisResult {
  const ruleLevel = ruleVerdict(rules.score);
  const verdict = ruleLevel === "unknown" ? "suspicious" : ruleLevel;
  const safeType: ScamType = rules.suspectedType ?? (rules.flags.length ? "Other" : "None");
  const scamType = verdict === "safe" ? "None" : safeType;
  const explanation =
    rules.flags.length > 0
      ? "A few warning signs were found. Treat this as risky and check with the real organization using a number you trust."
      : "I could not confirm that this message is safe. Pause and check with the sender through a number you already trust.";
  const familyWarning =
    scamType === "None"
      ? "Please pause before replying to a message that feels unusual. Check it with the real organization first. ScamCheck could not confirm it is safe."
      : `Please be careful: this message may be a ${scamType.toLowerCase()} scam. Do not pay, click links, or share private codes. Check with the real organization first.`;
  const actions: [string, string, string] = [
    "Stop. Do not reply, pay, click a link, or share a private code.",
    "Contact the bank, company, or agency using its official number or website.",
    "If money was sent, call 1930 now and report it at cybercrime.gov.in.",
  ];

  return {
    verdict,
    scamType,
    confidence: rules.score >= 60 ? Math.min(96, rules.score) : rules.score >= 30 ? 62 : 38,
    redFlags: rules.flags,
    explanation,
    actions,
    familyWarning,
    realityCheck: fallbackRealityCheck(scamType),
    containsSensitiveData: rules.containsSensitiveData,
    degraded: true,
  };
}

export function ruleContext(text: string): RuleResult {
  return analyzeRules(text);
}
