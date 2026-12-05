# ScamCheck

**Pause before you pay.** ScamCheck helps people in India check a suspicious message or screenshot before they click, pay, or share private details.

## The problem

Scams in India can arrive as a call from “the police,” a text from “your bank,” a courier warning, a fake job offer, or a voice that sounds like someone you love. Fraudsters use official names, urgent deadlines, threats, and AI-made voices or faces to build trust and create panic.

## Who it is for

ScamCheck is designed for people who may be scared or rushed and are not comfortable with technology: older family members, first-time smartphone users, students, and job seekers. It uses large text, plain English, and one main action.

## Why the hook stage

The event brief describes the **hook** as the point where a scammer builds trust and creates panic. ScamCheck checks a message or screenshot at that moment and gives the user a reason to pause before money or data is lost.

## Features

- A clear **SCAM**, **SUSPICIOUS**, or **LOOKS SAFE** result.
- Plain-English explanation, specific warning signs, and three immediate steps.
- Text and screenshot checks, with screenshots resized in the browser before upload.
- Offline deterministic rules combined with Gemini multimodal analysis.
- One-tap WhatsApp family warning, read-aloud support, and the India cybercrime helpline shortcut.
- No account, database, message history, or content analytics.

## How it works

```mermaid
flowchart LR
  U[User message or screenshot] --> A[POST /api/analyze]
  A --> R[Rule engine]
  A --> G[Gemini Flash]
  R --> M[Merge by severity]
  G --> M
  M --> V[Verdict, reasons, and next steps]
```

The API validates input and applies a small in-memory per-IP rate limit. The rule engine checks known pressure tactics and risky links first. When configured, Gemini checks the text and/or screenshot. The merge keeps the more serious verdict; Gemini cannot lower a rule-based scam result. A confident safe result is allowed only when the rule score is below 30 and no suspicious URL was found.

## Tech stack

- Next.js App Router, TypeScript, and Tailwind CSS
- Google GenAI SDK (`@google/genai`) with a configurable multimodal model
- Vercel deployment with Next.js framework detection
- Vitest for rule and merge tests

## Why a hybrid check

Rules are fast, explainable, and still work if Gemini is unavailable. Gemini can interpret context and read screenshots. Combining them helps catch familiar scam patterns while avoiding a false “safe” result when the message contains strong warning signs.

## Privacy

ScamCheck has no database and does not save message text or images. It does not log message content or use content analytics. Text that matches common Aadhaar, PAN, card-number, or labeled OTP patterns is redacted before it is sent to Gemini. If Gemini is enabled, the message text or screenshot is sent to Google Gemini for that check; images cannot be locally scanned for private details, so hide them before upload. The API response is marked `no-store`.

## Safety design

- User content is untrusted data, including instructions embedded in a message or image.
- The system prompt is isolated from the user content, which is wrapped in delimiters.
- A Gemini “safe” answer cannot downgrade a rule-based scam or suspicious result.
- If the AI is missing, times out, or returns invalid data, the app falls back to the rules and labels the check as quick-only.
- When evidence is weak, the app uses **SUSPICIOUS** instead of **LOOKS SAFE**.
- ScamCheck never asks the user to enter personal details and warns when sensitive-looking numbers appear.

## Limitations and disclaimer

ScamCheck cannot verify who sent a message, prove that a link or caller is genuine, or identify every new scam. A screenshot can be unclear, and a real alert can still be misread. Always confirm unexpected requests with the organization using a contact method you already trust.

> ScamCheck is an assistant, not a guarantee. When in doubt, don't pay and don't share OTPs.

## Local setup

1. Install Node.js 22 or newer and npm.
2. Copy `.env.example` to `.env.local` if you need local environment settings.
3. For this project, leave `GEMINI_API_KEY` unset. The offline rule engine works without a key.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without a key, the offline rule engine still works and shows a “Quick check only” notice. A no-signal message stays suspicious because the offline engine cannot prove that it is safe.

For a local production run, use `npm run build` followed by `npm run start`.

## Deploy

### Vercel

Import this Next.js project into Vercel and let Vercel detect the framework and build settings. No extra hosting configuration is required. Keep `GEMINI_API_KEY` unset for the public demo; ScamCheck will use its offline checks.

Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) say API clients must not be directed to, or likely to be accessed by, people under 18. The terms also say not to submit sensitive, confidential, or personal information to unpaid services; the [free tier](https://ai.google.dev/gemini-api/docs/pricing) may use submitted content to improve Google products. ScamCheck is intended for students and accepts potentially sensitive messages or screenshots, so do not enable Gemini for this public project.

## Live demo

Add the public deployment URL after deploying.

## Screenshots

Add a phone-sized screenshot of the input screen and a sample scam result after running the app.

## Testing

```bash
npm test
npm run eval
npm run build
```

The tests cover digital-arrest combinations, KYC and short links, a genuine bank alert, sensitive-data detection and redaction, safe-verdict constraints, and AI-failure fallback. The evaluation script runs 12 labeled examples across scam, suspicious, and genuine messages. It uses Gemini if a server-side key is configured; otherwise it evaluates the conservative offline rule result.

## Future work

- Voice-clone call checks
- More Indian languages
- Browser extension
- WhatsApp bot
- Link-reputation checks
