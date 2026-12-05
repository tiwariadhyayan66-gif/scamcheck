import { analyzeMessage } from "../lib/analyzer";

type Expected = "scam" | "suspicious" | "not scam";
const cases: Array<{ label: string; text: string; expected: Expected }> = [
  { label: "Digital arrest", expected: "scam", text: "CBI says you are under digital arrest. Stay on video and keep it secret. Transfer ₹50,000 to a safe account now or we will issue an arrest warrant." },
  { label: "Fake police call", expected: "scam", text: "Cyber cell police found your number in a case. Do not tell anyone or disconnect. Pay a verification amount now to avoid arrest." },
  { label: "KYC and bank link", expected: "scam", text: "KYC expired. Update immediately today or your bank account will be blocked: http://bit.ly/sbi-kyc" },
  { label: "Courier parcel", expected: "scam", text: "FedEx parcel seized by customs. Drugs were found. Pay a processing fee now or a police case will be filed." },
  { label: "Job fee", expected: "scam", text: "Work from home and earn ₹4,000/day. Pay a job registration fee today to unlock the guaranteed tasks." },
  { label: "Investment group", expected: "scam", text: "Join this VIP crypto tips group. Guaranteed returns and double your money today. Transfer ₹10,000 now to activate your account." },
  { label: "Electricity threat", expected: "scam", text: "Your electricity bill is not updated. Power will be disconnected tonight. Pay the verification amount immediately to stop disconnection." },
  { label: "Fake bank website", expected: "scam", text: "Urgent: update your SBI KYC today at https://sbi-kyc-update.xyz or your account will be blocked." },
  { label: "Short link only", expected: "suspicious", text: "Your package is waiting. Check the details here: https://bit.ly/track-3847" },
  { label: "Unverified KYC claim", expected: "suspicious", text: "Your bank KYC is pending. Please visit a nearby branch to ask about it." },
  { label: "Genuine transaction alert", expected: "not scam", text: "HDFC Bank: ₹1,250 was debited from your account ending 4321 at 10:42 AM. If this was not you, call the number printed on your card. We will never ask for your OTP or PIN." },
  { label: "Genuine deposit alert", expected: "not scam", text: "Your bank account ending 9876 received ₹2,000 on 5 December. View the transaction in your bank app." },
];

function passes(expected: Expected, actual: string): boolean {
  if (expected === "not scam") return actual !== "scam";
  if (expected === "suspicious") return actual === "suspicious" || actual === "scam";
  return actual === "scam";
}

const rows: Array<{ label: string; expected: string; actual: string; pass: string }> = [];
async function main() {
  for (const sample of cases) {
    const result = await analyzeMessage(sample.text);
    rows.push({ label: sample.label, expected: sample.expected, actual: result.verdict, pass: passes(sample.expected, result.verdict) ? "PASS" : "FAIL" });
  }

  console.table(rows);
  const failed = rows.filter((row) => row.pass === "FAIL").length;
  console.log(`${rows.length - failed}/${rows.length} checks passed${process.env.GEMINI_API_KEY ? " (Gemini enabled)" : " (offline rule engine; no message content saved)"}`);
  if (failed) process.exitCode = 1;
}

void main();
