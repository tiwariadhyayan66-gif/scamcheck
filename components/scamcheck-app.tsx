"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeRules } from "@/lib/rules";
import type { AnalysisResult, ImageInput } from "@/lib/types";

type ChosenImage = ImageInput & { previewUrl: string; filename: string };

const samples = [
  {
    label: "Digital arrest call",
    text: "URGENT: CBI cyber cell says your Aadhaar is linked to a money laundering case. Stay on the video call. Do not tell your family. Transfer ₹50,000 to an RBI safe account within 2 hours or an arrest warrant will be issued.",
  },
  {
    label: "KYC expired SMS",
    text: "SBI KYC expired. Update immediately today to avoid account blocked: http://bit.ly/sbi-kyc",
  },
  {
    label: "FedEx parcel with drugs",
    text: "FedEx notice: drugs and illegal items found in your parcel. Customs has seized the package. Pay a refundable processing fee now to avoid a police case.",
  },
  {
    label: "Work-from-home job offer",
    text: "Work from home! Like 5 posts and earn ₹3,000/day. Guaranteed income. Pay a small refundable registration fee to join our VIP task group today.",
  },
  {
    label: "Genuine bank alert",
    text: "HDFC Bank: ₹1,250 was debited from your account ending 4321 at 10:42 AM. If this was not you, call the number printed on your card. We will never ask for your OTP or PIN.",
  },
];

function confidenceLabel(score: number): string {
  if (score >= 80) return "High";
  if (score >= 55) return "Medium";
  return "Low";
}

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function compressScreenshot(file: File): Promise<{ data: string; mimeType: ImageInput["mimeType"]; previewUrl: string }> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const source = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("We could not open that image. Please choose another screenshot."));
      image.src = sourceUrl;
    });
    const scale = Math.min(1, 1280 / source.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("We could not prepare that image. Please try another screenshot.");
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!blob) throw new Error("We could not prepare that image. Please try another screenshot.");
    if (blob.size > 4 * 1024 * 1024) throw new Error("That screenshot is too large. Please choose a smaller image under 4 MB.");
    return {
      data: bytesToBase64(await blob.arrayBuffer()),
      mimeType: "image/webp",
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export default function ScamCheckApp() {
  const [text, setText] = useState("");
  const [image, setImage] = useState<ChosenImage | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const resultRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const localSensitive = useMemo(() => analyzeRules(text).containsSensitiveData, [text]);

  useEffect(() => {
    if (!result) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }), 50);
  }, [result]);

  useEffect(() => () => {
    if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
  }, [image]);

  function updateText(value: string) {
    setText(value.slice(0, 5_000));
    setResult(null);
    setError("");
  }

  function selectSample(sample: (typeof samples)[number]) {
    updateText(sample.text);
    setImage((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl);
      return null;
    });
    inputRef.current?.focus();
  }

  async function chooseImage(file?: File) {
    if (!file) return;
    if (!new Set(["image/png", "image/jpeg", "image/webp"]).has(file.type)) {
      setError("Please choose a PNG, JPG, or WebP screenshot.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("That screenshot is too large to prepare. Please choose a smaller image.");
      return;
    }
    setError("");
    try {
      const compressed = await compressScreenshot(file);
      setImage((current) => {
        if (current) URL.revokeObjectURL(current.previewUrl);
        return { ...compressed, filename: file.name };
      });
      setResult(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "We could not prepare that image. Please try again.");
    }
  }

  function removeImage() {
    if (image) URL.revokeObjectURL(image.previewUrl);
    setImage(null);
  }

  async function checkMessage() {
    const cleanText = text.trim();
    if (!cleanText && !image) {
      setError("Paste a message or upload a screenshot to check it.");
      return;
    }
    if (cleanText.length > 5_000) {
      setError("That message is too long. Please keep it under 5,000 characters.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleanText || undefined,
          image: image ? { data: image.data, mimeType: image.mimeType } : undefined,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(typeof payload?.error === "string" ? payload.error : "We could not check that message. Please try again.");
        return;
      }
      if (!payload || typeof payload.verdict !== "string") {
        setError("We could not check that message. Please try again.");
        return;
      }
      setResult(payload as AnalysisResult);
    } catch {
      setError("We could not connect. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    removeImage();
    setText("");
    setResult(null);
    setError("");
    inputRef.current?.focus();
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function readAloud() {
    if (!result || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const words = `${result.explanation} ${result.actions.map((action, index) => `Step ${index + 1}. ${action}`).join(" ")}`;
    const utterance = new SpeechSynthesisUtterance(words);
    utterance.lang = "en-IN";
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  }

  const resultTitle = result?.verdict === "scam"
    ? "THIS IS A SCAM"
    : result?.verdict === "suspicious"
      ? "BE CAREFUL: THIS LOOKS SUSPICIOUS"
      : "LOOKS SAFE";
  const shareUrl = result
    ? `https://wa.me/?text=${encodeURIComponent(`${result.familyWarning} Checked with ScamCheck.`)}`
    : "#";

  return (
    <main className="shell">
      <header>
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true">🛡️</span>
          <h1 className="brand-name">ScamCheck</h1>
        </div>
        <p className="brand-subtitle">Got a suspicious message or call? Check it here before you do anything.</p>
        <div className="trust-row" aria-label="How ScamCheck works">
          <span className="trust-pill">No account needed</span>
          <span className="trust-pill">Private check</span>
          <span className="trust-pill">A few seconds</span>
        </div>
      </header>

      <section className="card input-card" aria-labelledby="input-heading">
        <label className="section-label" id="input-heading" htmlFor="message-input">Paste the message here</label>
        <textarea
          ref={inputRef}
          id="message-input"
          className="message-input"
          rows={6}
          maxLength={5_000}
          placeholder="Paste the message here…"
          value={text}
          onChange={(event) => updateText(event.target.value)}
          aria-describedby="message-help message-count"
        />
        <div className="input-meta">
          <span id="message-help">You can hide private details before checking.</span>
          <span id="message-count" aria-live="polite">{text.length}/5,000</span>
        </div>
        {localSensitive && (
          <div className="private-warning" role="status">
            <span aria-hidden="true">⚠️</span>
            <span><strong>Private details may be in this message.</strong> Hide any OTP, ID, or card number before checking.</span>
          </div>
        )}

        <div className="upload-row">
          <label className="upload-button" htmlFor="screenshot-input">
            <span aria-hidden="true">📷</span> Upload a screenshot
            <input
              id="screenshot-input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Upload a screenshot"
              onChange={(event) => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ""; }}
            />
          </label>
          {image && (
            <div className="image-preview">
              <img src={image.previewUrl} alt={`Preview of ${image.filename}`} />
              <span>{image.filename}</span>
              <button className="remove-image" type="button" onClick={removeImage} aria-label="Remove screenshot">✕</button>
            </div>
          )}
        </div>

        <button className="primary-button" type="button" onClick={() => void checkMessage()} disabled={loading || (!text.trim() && !image)}>
          {loading ? "Checking…" : "Check this message"}
        </button>

        <div className="sample-block">
          <p className="sample-heading">Try a sample</p>
          <div className="sample-list">
            {samples.map((sample) => (
              <button key={sample.label} className="sample-chip" type="button" onClick={() => selectSample(sample)}>
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="error-box" role="alert">
            {error} <button className="retry-link" type="button" onClick={() => void checkMessage()}>Try again</button>
          </div>
        )}
      </section>

      {loading && (
        <section className="card loading-card" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <div><p className="loading-title">Checking…</p><p className="loading-caption">This takes a few seconds. Keep this page open.</p></div>
        </section>
      )}

      {result && (
        <section ref={resultRef} className="card result-card" aria-labelledby="result-title" aria-live="polite" tabIndex={-1}>
          {result.containsSensitiveData && (
            <div className="private-warning sensitive-result" role="status">
              <span aria-hidden="true">⚠️</span>
              <span><strong>Your message may contain private details.</strong> Never share an OTP, Aadhaar, PAN, card number, or password. Hide these before checking next time.</span>
            </div>
          )}
          {result.degraded && <p className="degraded-note">Quick check only (AI was unavailable).</p>}
          <div className={`verdict-banner ${result.verdict}`}>
            <span className="verdict-icon" aria-hidden="true">{result.verdict === "scam" ? "🔴" : result.verdict === "suspicious" ? "🟡" : "🟢"}</span>
            <div className="verdict-copy">
              <h2 id="result-title">{resultTitle}</h2>
              <p>{result.verdict === "scam" ? "Stop. Do not pay, click, or share details." : result.verdict === "suspicious" ? "Pause and check with someone you trust." : "No clear warning signs found. Stay alert."}</p>
            </div>
          </div>

          <div className="result-content">
            <div className="result-meta">
              <span className="type-badge">{result.scamType === "None" ? "Message check" : result.scamType}</span>
              <div className="confidence" aria-label={`Confidence ${confidenceLabel(result.confidence)}, ${result.confidence} percent`}>
                <div className="confidence-label"><span>Confidence: {confidenceLabel(result.confidence)}</span><span>{result.confidence}%</span></div>
                <div className="confidence-track" aria-hidden="true"><div className="confidence-fill" style={{ width: `${result.confidence}%` }} /></div>
              </div>
            </div>

            <section className="result-section">
              <h3>Why we think so</h3>
              <p>{result.explanation}</p>
              <div className="reality-box"><strong>Reality check</strong><p>{result.realityCheck}</p></div>
            </section>

            <section className="result-section">
              <h3>Warning signs found</h3>
              {result.redFlags.length ? (
                <ul className="flag-list">
                  {result.redFlags.map((flag, index) => (
                    <li className="flag-item" key={`${flag.label}-${index}`}>
                      <span className="flag-icon" aria-hidden="true">⚠️</span>
                      <span><strong>{flag.label}</strong><span>{flag.detail}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p>No clear warning signs found. Still check unexpected requests through official channels.</p>}
            </section>

            <section className="result-section">
              <h3>What to do RIGHT NOW</h3>
              <ol className="action-list">
                {result.actions.map((action, index) => (
                  <li className="action-item" key={`${index}-${action}`}><span className="action-number" aria-hidden="true">{index + 1}</span><span>{action}</span></li>
                ))}
              </ol>
            </section>

            {result.verdict !== "safe" && (
              <div className="emergency">
                <p>Already paid or shared details?</p>
                <a className="call-button" href="tel:1930"><span aria-hidden="true">📞</span> Call 1930 now</a>
                <a className="report-button" href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">Report online at cybercrime.gov.in</a>
              </div>
            )}

            <div className="result-actions">
              <a className="share-button" href={shareUrl} target="_blank" rel="noreferrer"><span aria-hidden="true">📲</span> Warn my family on WhatsApp</a>
              <button className="secondary-button" type="button" onClick={readAloud}><span aria-hidden="true">🔊</span> Read aloud</button>
              <button className="secondary-button" type="button" onClick={reset}>Check another message</button>
            </div>
          </div>
        </section>
      )}

      <footer className="footer">
        <p className="privacy-line">We never save your messages or images.</p>
        <p>If enabled, message text or an image is sent to Gemini for this check only.</p>
        <p>ScamCheck is an assistant, not a guarantee. When in doubt, don’t pay and don’t share OTPs.</p>
        <p>Built for PromptWars x Quad Bengaluru</p>
      </footer>
    </main>
  );
}
