import { NextResponse } from "next/server";
import { analyzeMessage } from "@/lib/analyzer";
import type { ImageInput } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TEXT = 5_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_JSON_BYTES = 5_800_000;
const MAX_MULTIPART_BYTES = MAX_IMAGE_BYTES + MAX_TEXT + 64_000;
const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const requestsPerMinute = 20;
const rateWindowMs = 60_000;

type RateEntry = { start: number; count: number };
const globalForRateLimit = globalThis as typeof globalThis & { scamCheckRateLimit?: Map<string, RateEntry> };
const rateLimit = (globalForRateLimit.scamCheckRateLimit ??= new Map());

function jsonError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers });
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const addresses = forwarded?.split(",").map((value) => value.trim()).filter(Boolean);
  return addresses?.at(-1) || request.headers.get("x-real-ip") || "unknown";
}

function withinRateLimit(address: string): boolean {
  const now = Date.now();
  const entry = rateLimit.get(address);
  if (!entry || now - entry.start >= rateWindowMs) {
    rateLimit.set(address, { start: now, count: 1 });
    if (rateLimit.size > 2_000) {
      for (const [key, value] of rateLimit) if (now - value.start >= rateWindowMs) rateLimit.delete(key);
    }
    return true;
  }
  if (entry.count >= requestsPerMinute) return false;
  entry.count += 1;
  return true;
}

function decodeBase64(value: string): Uint8Array | null {
  if (!value || !/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 === 1) return null;
  try {
    return Buffer.from(value, "base64");
  } catch {
    return null;
  }
}

function imageMatchesMime(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/png") return bytes.length >= 8 && bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
  if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/webp") {
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

function imageInput(data: string, mimeType: string): ImageInput | string {
  if (!allowedMimeTypes.has(mimeType)) return "Please upload a PNG, JPG, or WebP screenshot.";
  const bytes = decodeBase64(data);
  if (!bytes) return "That screenshot could not be read. Please choose it again.";
  if (bytes.byteLength > MAX_IMAGE_BYTES) return "That screenshot is too large. Please choose an image under 4 MB.";
  if (!imageMatchesMime(bytes, mimeType)) return "That file does not match its image type. Please choose a PNG, JPG, or WebP screenshot.";
  return { data, mimeType: mimeType as ImageInput["mimeType"] };
}

async function readJson(request: Request): Promise<{ text?: unknown; image?: unknown; mimeType?: unknown }> {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_JSON_BYTES) throw new InputError("That request is too large. Please use an image under 4 MB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new InputError("We could not read that request. Please try again.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BYTES) {
        void reader.cancel();
        throw new InputError("That request is too large. Please use an image under 4 MB.", 413);
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("We could not read that request. Please try again.", 400);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid JSON body");
    return parsed as { text?: unknown; image?: unknown; mimeType?: unknown };
  } catch {
    throw new InputError("We could not read that request. Please try again.", 400);
  }
}

class InputError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function readRequest(request: Request): Promise<{ text: string; image?: ImageInput }> {
  let rawText: unknown;
  let rawImage: unknown;
  let rawMimeType: unknown;

  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_MULTIPART_BYTES) throw new InputError("That screenshot is too large. Please choose an image under 4 MB.", 413);
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new InputError("We could not read that request. Please try again.", 400);
    }
    rawText = form.get("text");
    const file = form.get("image");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_IMAGE_BYTES) throw new InputError("That screenshot is too large. Please choose an image under 4 MB.", 400);
      const mimeType = file.type;
      if (!allowedMimeTypes.has(mimeType)) throw new InputError("Please upload a PNG, JPG, or WebP screenshot.", 400);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!imageMatchesMime(bytes, mimeType)) throw new InputError("That file does not match its image type. Please choose a PNG, JPG, or WebP screenshot.", 400);
      rawImage = Buffer.from(bytes).toString("base64");
      rawMimeType = mimeType;
    }
  } else {
    const body = await readJson(request);
    rawText = body.text;
    rawImage = body.image;
    rawMimeType = body.mimeType;
    if (rawImage && typeof rawImage === "object") {
      const value = rawImage as { data?: unknown; base64?: unknown; mimeType?: unknown };
      rawImage = value.data ?? value.base64;
      rawMimeType = value.mimeType ?? rawMimeType;
    }
  }

  let text = "";
  if (rawText !== undefined && rawText !== null && rawText !== "") {
    if (typeof rawText !== "string") throw new InputError("Please paste a text message or upload a screenshot.", 400);
    text = rawText.trim();
    if (text.length > MAX_TEXT) throw new InputError("That message is too long. Please keep it under 5,000 characters.", 400);
    if (!text) rawText = undefined;
  }

  let image: ImageInput | undefined;
  if (rawImage !== undefined && rawImage !== null && rawImage !== "") {
    if (typeof rawImage !== "string" || typeof rawMimeType !== "string") {
      throw new InputError("Please upload a PNG, JPG, or WebP screenshot.", 400);
    }
    const result = imageInput(rawImage, rawMimeType);
    if (typeof result === "string") throw new InputError(result, 400);
    image = result;
  }

  if (!text && !image) throw new InputError("Paste a message or upload a screenshot to check it.", 400);
  return { text, image };
}

export async function POST(request: Request) {
  if (!withinRateLimit(clientAddress(request))) {
    return jsonError("You have checked several messages just now. Please wait a minute and try again.", 429, { "Retry-After": "60" });
  }

  try {
    const { text, image } = await readRequest(request);
    const result = await analyzeMessage(text, image);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, error.status);
    return jsonError("We could not check that message right now. Please try again.", 500);
  }
}
