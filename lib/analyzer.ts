import { analyzeWithGemini } from "@/lib/gemini";
import { fallbackAnalysis, mergeAnalysis } from "@/lib/merge";
import { analyzeRules } from "@/lib/rules";
import type { AnalysisResult, ImageInput } from "@/lib/types";

export async function analyzeMessage(text: string, image?: ImageInput): Promise<AnalysisResult> {
  const rules = analyzeRules(text);
  try {
    const model = await analyzeWithGemini(text, image, rules);
    return mergeAnalysis(rules, model);
  } catch {
    return fallbackAnalysis(rules);
  }
}
