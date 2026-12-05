import { describe, expect, it } from "vitest";
import { fallbackAnalysis, mergeAnalysis } from "@/lib/merge";
import { analyzeRules } from "@/lib/rules";
import type { GeminiResult } from "@/lib/types";

const safeModel: GeminiResult = {
  verdict: "safe",
  scamType: "None",
  confidence: 99,
  redFlags: [],
  explanation: "This is an informational transaction alert.",
  actions: ["Check the transaction in your bank app.", "Use the number on your card if you need help.", "Never share an OTP or PIN."],
  familyWarning: "This alert looks informational. Still check your bank app if you are unsure.",
  realityCheck: "Banks do not ask customers to share an OTP or PIN.",
  containsSensitiveData: false,
};

describe("hybrid verdict merge", () => {
  it("never lets a safe Gemini answer downgrade a rule-based scam", () => {
    const rules = analyzeRules("CBI digital arrest. Do not tell your family. Transfer ₹50,000 to a safe account now or police will arrest you.");
    const result = mergeAnalysis(rules, safeModel);
    expect(result.verdict).toBe("scam");
  });

  it("returns a degraded rule-only result when Gemini fails", () => {
    const rules = analyzeRules("Your KYC expired. Update immediately: http://bit.ly/bank-help");
    const result = fallbackAnalysis(rules);
    expect(result.degraded).toBe(true);
    expect(result.verdict).toBe("scam");
    expect(result.redFlags).toEqual(rules.flags);
  });

  it("allows safe only for a confident model result with no rule risk or suspicious link", () => {
    const rules = analyzeRules("HDFC Bank: ₹2,000 was debited. Call the number printed on your card if this was not you.");
    expect(mergeAnalysis(rules, safeModel).verdict).toBe("safe");
    const linked = analyzeRules("HDFC Bank: transaction notice https://hdfc-secure-update.xyz");
    expect(mergeAnalysis(linked, safeModel).verdict).not.toBe("safe");
  });
});
