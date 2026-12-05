import { describe, expect, it } from "vitest";
import { analyzeRules, detectSensitiveData, redactSensitiveData, ruleVerdict } from "@/lib/rules";

describe("deterministic scam rules", () => {
  it("marks a digital arrest threat with secrecy and payment pressure as a scam", () => {
    const result = analyzeRules("CBI cyber cell: digital arrest. Do not tell your family. Transfer ₹50,000 to a safe account now or an arrest warrant will be issued.");
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(ruleVerdict(result.score)).toBe("scam");
    expect(result.suspectedType).toBe("Digital Arrest");
  });

  it("marks a KYC message with a shortened link as at least suspicious", () => {
    const result = analyzeRules("KYC expired. Update immediately or your account will be blocked: http://bit.ly/sbi-check");
    expect(result.score).toBeGreaterThanOrEqual(30);
    expect(ruleVerdict(result.score)).not.toBe("unknown");
    expect(result.hasSuspiciousUrl).toBe(true);
  });

  it("does not call a genuine HDFC-style transaction alert a scam", () => {
    const result = analyzeRules("HDFC Bank: ₹1,250 was debited from your account ending 4321 at 10:42 AM. If this was not you, call the number printed on your card. We will never ask for your OTP or PIN.");
    expect(ruleVerdict(result.score)).not.toBe("scam");
    expect(result.hasSuspiciousUrl).toBe(false);
  });

  it("detects Aadhaar-like, PAN, card-like, and labeled OTP data", () => {
    expect(detectSensitiveData("Aadhaar: 1234 5678 9012")).toBe(true);
    expect(detectSensitiveData("PAN: ABCDE1234F")).toBe(true);
    expect(detectSensitiveData("Card number: 4111 1111 1111 1111")).toBe(true);
    expect(detectSensitiveData("Your OTP is 482913")).toBe(true);
  });

  it("removes private numbers before model analysis without repeating them", () => {
    const redacted = redactSensitiveData("OTP is 482913 and Aadhaar 1234 5678 9012");
    expect(redacted).not.toContain("482913");
    expect(redacted).not.toContain("1234 5678 9012");
  });
});
