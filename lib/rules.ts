import type { Flag, RuleResult, RuleVerdict, ScamType } from "@/lib/types";

type Rule = {
  key: string;
  label: string;
  detail: string;
  weight: number;
  type: ScamType;
  test: RegExp;
};

const rules: Rule[] = [
  {
    key: "urgency",
    label: "Pressure to act fast",
    detail: "The message uses a deadline or threat to stop you from thinking clearly.",
    weight: 18,
    type: "Other",
    test: /\b(?:act\s+now|immediately|within\s+(?:\d+\s*)?(?:hours?|minutes?)|last\s+warning|urgent|today\s+only|final\s+notice|before\s+(?:midnight|tonight)|account.{0,45}(?:blocked|suspended)|(?:blocked|suspended).{0,30}account|disconnect.{0,35}tonight)\b/i,
  },
  {
    key: "authority",
    label: "Official name used to scare you",
    detail: "A government agency, police force, bank regulator, or courier is named to make the message feel official.",
    weight: 20,
    type: "Fake Police/CBI",
    test: /\b(?:CBI|ED|NCB|police|cyber\s*cell|customs|TRAI|RBI|Supreme\s+Court|FedEx|DHL|India\s*Post|income\s+tax\s+department)\b/i,
  },
  {
    key: "secrecy",
    label: "Asked to keep it secret",
    detail: "Scammers isolate people by asking them not to tell family or hang up.",
    weight: 32,
    type: "Other",
    test: /\b(?:do\s+not|don't|never)\s+(?:tell|inform|contact|call|speak\s+to|disconnect|hang\s+up).{0,45}(?:anyone|family|bank|police|call|video)|keep\s+(?:this|it)\s+confidential|stay\s+on\s+(?:the\s+)?(?:video\s+)?call|do\s+not\s+disconnect|don't\s+disconnect\b/i,
  },
  {
    key: "money",
    label: "Asked for money or account access",
    detail: "The message asks for payment, a private code, screen sharing, or remote-access app.",
    weight: 30,
    type: "Other",
    test: /\b(?:send\s+₹|transfer\s+(?:₹|rs\.?|inr)?|pay\s+(?:₹|rs\.?|inr)?|processing\s+fee|refundable\s+deposit|verification\s+amount|safe\s+account|RBI\s+safe\s+account|share\s+screen|screen\s+share|install\s+(?:anydesk|teamviewer|quick\s*support)|(?:share|send|tell|provide|confirm|enter|verify)\s+(?:me\s+)?(?:your\s+)?(?:OTP|CVV|PIN|UPI\s*PIN|password|card\s+details)|(?:OTP|CVV|UPI\s*PIN)\s+(?:needed|required|to\s+verify))\b/i,
  },
  {
    key: "kyc",
    label: "Bank or KYC threat",
    detail: "A KYC, PAN, or bank-block warning is being used to push you into quick action.",
    weight: 22,
    type: "KYC/Bank",
    test: /\b(?:KYC\s*(?:is\s*)?(?:expired|pending|update|re-?verify)|(?:update|verify|complete)\s+(?:your\s+)?KYC|PAN\s+(?:update|verification)|debit\s+card\s+blocked|bank\s+account\s+(?:blocked|suspended)|account\s+will\s+be\s+blocked)\b/i,
  },
  {
    key: "courier",
    label: "Parcel or customs threat",
    detail: "The message claims a parcel has illegal items or demands a fee to release it.",
    weight: 22,
    type: "Courier/Parcel",
    test: /\b(?:parcel|courier|package|shipment).{0,70}(?:drugs|illegal\s+items|customs|seized|held|fee|duty)|(?:drugs|illegal\s+items|customs\s+duty|package\s+seized).{0,70}(?:parcel|courier|package|pay|fee)?\b/i,
  },
  {
    key: "job",
    label: "Job offer asks for money or promises easy pay",
    detail: "The offer promises easy income or asks for a registration fee before work starts.",
    weight: 24,
    type: "Job Offer",
    test: /\b(?:work\s+from\s+home|like\s+and\s+earn|task[- ]based\s+job|registration\s+fee\s+for\s+(?:a\s+)?job|job\s+registration\s+fee|earn\s+₹?\s*[\d,]+\s*(?:per\s+day|\/day)|guaranteed\s+(?:daily\s+)?income)\b/i,
  },
  {
    key: "familyEmergency",
    label: "Family emergency story",
    detail: "A sudden family emergency can be used to rush you into sending money before you can check the story.",
    weight: 24,
    type: "Family Emergency/Voice Clone",
    test: /\b(?:(?:your|my)\s+(?:son|daughter|mother|father|brother|sister|child|parent|relative).{0,65}(?:accident|hospital|arrest|trouble|emergency)|(?:voice|video).{0,35}(?:clone|AI[- ]generated|fake)|(?:emergency|accident).{0,55}(?:send|transfer|pay))\b/i,
  },
  {
    key: "investment",
    label: "Unrealistic investment promise",
    detail: "The message promises guaranteed or unusually high returns, often through a private group.",
    weight: 24,
    type: "Investment",
    test: /\b(?:guaranteed\s+returns?|double\s+your\s+money|crypto\s+(?:or\s+)?stock\s+tips|VIP\s+group|investment\s+group|daily\s+profit)\b/i,
  },
  {
    key: "utility",
    label: "Utility bill disconnection threat",
    detail: "A power or utility warning says service will stop unless you act right away.",
    weight: 24,
    type: "Utility Bill",
    test: /\b(?:power|electricity|electric)\s+(?:will\s+be\s+)?disconnected\s+(?:tonight|today)|bill\s+(?:is\s+)?not\s+updated|electricity\s+bill\s+pending\b/i,
  },
];

const digitalArrestPattern = /\bdigital\s*arrest\b|\barrest\s+warrant\b|\b(arrest|detain).{0,50}(?:video\s+call|online|phone)\b/i;
const linkPattern = /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b(?:bit\.ly|tinyurl\.com|cutt\.ly|t\.co|is\.gd|rb\.gy|shorturl\.at)\/[a-z0-9_-]+/gi;
const shortenerPattern = /\b(?:bit\.ly|tinyurl\.com|cutt\.ly|t\.co|is\.gd|rb\.gy|shorturl\.at|ow\.ly|goo\.gl)\b/i;
const suspiciousTldPattern = /\.(?:xyz|top|click|loan|vip)(?:[/:?#\s]|$)/i;
const ipUrlPattern = /(?:https?:\/\/)?(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:[/?#]|$)/i;
const apkPattern = /\.apk(?:[?#\s]|$)/i;
const punycodePattern = /xn--/i;
const lookalikeBrandPattern = /\b(?:sbi|hdfc|hdfcbank|icici|axisbank|paytm|amazon|fedex|dhl)[-_](?:kyc|secure|update|verify|login|account|support|parcel|delivery)[a-z0-9.-]*\.(?:[a-z]{2,})\b/i;

const aadhaarPattern = /(?<!\d)(?:\d[\s-]?){11}\d(?!\d)/;
const panPattern = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/i;
const cardPattern = /(?<!\d)(?:\d[ -]?){15}\d(?!\d)/;
const labeledOtpPattern = /\bOTP\s*(?:is|:|=)?\s*\d{4,8}\b/i;

export function detectSensitiveData(text: string): boolean {
  return aadhaarPattern.test(text) || panPattern.test(text) || cardPattern.test(text) || labeledOtpPattern.test(text);
}

export function redactSensitiveData(text: string): string {
  return text
    .replace(/(\bOTP\s*(?:is|:|=)?\s*)\d{4,8}\b/gi, "$1[hidden]")
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, "[hidden PAN]")
    .replace(/(?<!\d)(?:\d[\s-]?){15}\d(?!\d)/g, "[hidden card number]")
    .replace(/(?<!\d)(?:\d[\s-]?){11}\d(?!\d)/g, "[hidden ID number]");
}

function hasUnnegatedCredentialRequest(text: string): boolean {
  const pattern = /(?:share|send|tell|provide|confirm|enter|verify)\s+(?:me\s+)?(?:your\s+)?(?:OTP|CVV|PIN|UPI\s*PIN|password|card\s+details)/gi;
  for (const match of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, (match.index ?? 0) - 32), match.index ?? 0);
    if (!/(?:do\s+not|don't|never)\s+(?:(?:ever|share|give|tell|send|enter|reveal)\s+)?$/i.test(before)) return true;
  }
  return false;
}

function suspiciousUrl(text: string): boolean {
  const matches = [...text.matchAll(linkPattern)].map((match) => match[0].replace(/[.,!?;:)\]]+$/g, ""));
  const hasUrl = matches.length > 0 || /\b(?:bit\.ly|tinyurl\.com|cutt\.ly|t\.co)\//i.test(text);
  if (!hasUrl) return false;
  return (
    shortenerPattern.test(text) ||
    suspiciousTldPattern.test(text) ||
    ipUrlPattern.test(text) ||
    apkPattern.test(text) ||
    punycodePattern.test(text) ||
    lookalikeBrandPattern.test(text)
  );
}

function addFlag(flags: Flag[], label: string, detail: string): void {
  if (!flags.some((flag) => flag.label === label)) flags.push({ label, detail });
}

export function analyzeRules(text: string): RuleResult {
  const normalized = text.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ");
  const flags: Flag[] = [];
  const matched = new Set<string>();
  let score = 0;

  for (const rule of rules) {
    if (rule.key === "money") {
      const moneyPattern = new RegExp(rule.test.source, rule.test.flags);
      const hasNonCredentialMoney = /\b(?:send\s+₹|transfer\s+(?:₹|rs\.?|inr)?|pay\s+(?:₹|rs\.?|inr)?|processing\s+fee|refundable\s+deposit|verification\s+amount|safe\s+account|RBI\s+safe\s+account|share\s+screen|screen\s+share|install\s+(?:anydesk|teamviewer|quick\s*support))\b/i.test(normalized);
      if (!hasNonCredentialMoney && !hasUnnegatedCredentialRequest(normalized)) continue;
      if (!moneyPattern.test(normalized) && !hasUnnegatedCredentialRequest(normalized)) continue;
    } else if (!rule.test.test(normalized)) {
      continue;
    }
    matched.add(rule.key);
    score += rule.weight;
    addFlag(flags, rule.label, rule.detail);
  }

  const hasDigitalArrest = digitalArrestPattern.test(normalized);
  if (hasDigitalArrest) {
    matched.add("digitalArrest");
    score = Math.max(score, 68);
    addFlag(flags, "Digital arrest threat", "Police do not arrest people through a video call or ask them to pay to end an investigation.");
  }

  const hasSuspiciousUrl = suspiciousUrl(normalized);
  if (hasSuspiciousUrl) {
    matched.add("link");
    score += 35;
    addFlag(flags, "Suspicious link", "This link is shortened, uses an unusual website ending, or looks like a copied brand website.");
  }

  if (matched.has("authority") && matched.has("secrecy") && matched.has("money")) score += 40;
  else if (matched.has("authority") && matched.has("secrecy")) score += 18;
  if ((matched.has("job") || matched.has("investment")) && matched.has("money")) score += 15;
  if (matched.has("urgency") && matched.size > 1) score += 8;

  const containsSensitiveData = detectSensitiveData(normalized);
  if (containsSensitiveData) {
    addFlag(flags, "Personal details detected", "This message may include a private code or ID number. Hide it before sharing.");
    score += 5;
  }

  let suspectedType: ScamType | null = null;
  if (hasDigitalArrest) suspectedType = "Digital Arrest";
  else if (matched.has("job")) suspectedType = "Job Offer";
  else if (matched.has("familyEmergency")) suspectedType = "Family Emergency/Voice Clone";
  else if (matched.has("investment")) suspectedType = "Investment";
  else if (matched.has("courier")) suspectedType = "Courier/Parcel";
  else if (matched.has("utility")) suspectedType = "Utility Bill";
  else if (matched.has("kyc")) suspectedType = "KYC/Bank";
  else if (hasSuspiciousUrl) suspectedType = "Fake Website/Link";
  else if (matched.has("authority")) suspectedType = "Fake Police/CBI";
  else if (matched.has("money") || matched.has("secrecy") || matched.has("urgency")) suspectedType = "Other";

  return {
    score: Math.min(100, score),
    flags,
    suspectedType,
    containsSensitiveData,
    hasSuspiciousUrl,
  };
}

export function ruleVerdict(score: number): RuleVerdict {
  if (score >= 60) return "scam";
  if (score >= 30) return "suspicious";
  return "unknown";
}
