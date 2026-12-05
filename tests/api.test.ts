import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/analyze/route";

const onePixelPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlWHZsAAAAASUVORK5CYII=";
const priorApiKey = process.env.GEMINI_API_KEY;
let ipCounter = 0;

function makeRequest(body: unknown): Request {
  ipCounter += 1;
  return new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": `test-${ipCounter}` },
    body: JSON.stringify(body),
  });
}

describe("analysis API validation", () => {
  beforeEach(() => { delete process.env.GEMINI_API_KEY; });
  afterEach(() => {
    if (priorApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = priorApiKey;
  });

  it("returns a friendly error when both inputs are empty", async () => {
    const response = await POST(makeRequest({}));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/paste a message or upload a screenshot/i);
  });

  it("rejects text over 5,000 characters", async () => {
    const response = await POST(makeRequest({ text: "x".repeat(5_001) }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/5,000 characters/i);
  });

  it("rejects an unsupported image type", async () => {
    const response = await POST(makeRequest({ image: { data: onePixelPng, mimeType: "image/gif" } }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/PNG, JPG, or WebP/i);
  });

  it("accepts a PNG screenshot and returns a degraded no-AI result", async () => {
    const response = await POST(makeRequest({ image: { data: onePixelPng, mimeType: "image/png" } }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.verdict).toBe("suspicious");
    expect(result.degraded).toBe(true);
  });
});
