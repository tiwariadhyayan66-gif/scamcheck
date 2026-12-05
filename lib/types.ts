export const SCAM_TYPES = [
  "Digital Arrest",
  "Fake Police/CBI",
  "KYC/Bank",
  "Courier/Parcel",
  "Job Offer",
  "Investment",
  "Utility Bill",
  "Fake Website/Link",
  "Family Emergency/Voice Clone",
  "Other",
  "None",
] as const;

export type ScamType = (typeof SCAM_TYPES)[number];
export type Verdict = "scam" | "suspicious" | "safe";
export type RuleVerdict = Verdict | "unknown";

export type Flag = {
  label: string;
  detail: string;
};

export type RuleResult = {
  score: number;
  flags: Flag[];
  suspectedType: ScamType | null;
  containsSensitiveData: boolean;
  hasSuspiciousUrl: boolean;
};

export type AnalysisResult = {
  verdict: Verdict;
  scamType: ScamType;
  confidence: number;
  redFlags: Flag[];
  explanation: string;
  actions: [string, string, string];
  familyWarning: string;
  realityCheck: string;
  containsSensitiveData: boolean;
  degraded: boolean;
};

export type GeminiResult = Omit<AnalysisResult, "degraded">;

export type ImageInput = {
  data: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
};
