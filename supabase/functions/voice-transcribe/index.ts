import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { GatewayError, transcribeAudio } from "npm:@lovable.dev/ai-gateway@0.2.1";
import type {} from "../_shared/ai-gateway/models.d.ts";

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };
const maxAudioBytes = 15 * 1024 * 1024;

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Use a voice recording to transcribe." });

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) return reply(400, { error: "No recording was received. Please record again." });
    if (audio.size < 1024) return reply(400, { error: "That recording was too short. Please record again." });
    if (audio.size > maxAudioBytes) return reply(413, { error: "That recording is too long. Please record a shorter command." });
    if (!audio.type.startsWith("audio/")) return reply(415, { error: "This audio format is not supported. Please record again." });

    const rawCategories = form.get("budgetCategories");
    let categories: string[] = [];
    if (typeof rawCategories === "string") {
      try {
        const parsed: unknown = JSON.parse(rawCategories);
        if (Array.isArray(parsed)) {
          categories = parsed.filter((value): value is string => typeof value === "string")
            .map((value) => value.trim().slice(0, 40)).filter(Boolean).slice(0, 40);
        }
      } catch {
        categories = [];
      }
    }

    const keywords = Array.from(new Set([
      ...categories,
      "rupees", "Indian rupees", "cash", "UPI", "Swiggy", "Zomato", "Paytm", "PhonePe",
      "auto", "bus", "BMTC", "metro", "chai", "snacks", "temple", "Sayed", "Wasim", "Osim",
    ])).slice(0, 80);

    const result = await transcribeAudio({
      model: "openai/gpt-transcribe",
      file: audio,
      language: "en",
      keywords,
      temperature: 0,
      response_format: "json",
      prompt: "Transcribe only what is audible in this Indian English recording. Preserve names, amounts, dates, places, categories, and payment methods as spoken. Do not invent missing words, expand numbers, or rewrite grammar. The keywords are spelling hints only; include one only if it was actually spoken.",
    });

    const text = typeof result === "string" ? result : result.text;
    if (!text.trim()) return reply(422, { error: "No speech was clear enough to transcribe. Please try again or type it." });
    return reply(200, { text: text.trim() });
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("Voice transcription gateway failure", {
        code: error.code,
        httpStatus: error.httpStatus,
        outcome: error.outcome,
        ids: error.ids,
      });
      if (error.httpStatus === 402) return reply(402, { error: "Voice transcription credits are unavailable right now." });
      if (error.httpStatus === 429) return reply(429, { error: "Voice transcription is busy. Please wait a moment before trying again." });
      if (error.httpStatus === 403) return reply(503, { error: "Voice transcription is temporarily unavailable." });
    } else {
      console.error("Voice transcription failed", error);
    }
    return reply(502, { error: "Voice transcription could not finish. Your recording is kept here so you can retry." });
  }
});