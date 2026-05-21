// Schedule AI agent — translates a free-form user prompt into structured
// add / update / delete actions for the Daily Tracker.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

interface ExistingItem {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  category: string;
  repeat: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const { prompt, currentItems = [], dateLabel } = await req.json();
    if (typeof prompt !== "string" || !prompt.trim()) {
      return new Response(JSON.stringify({ error: "Prompt is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const existing = (currentItems as ExistingItem[]).map(i =>
      `- [${i.id}] "${i.title}" ${i.startTime}-${i.endTime} (${i.category}, repeat:${i.repeat})`
    ).join("\n") || "(none)";

    const system = `You are a scheduling agent for a daily planner. Convert the user's natural-language request into a list of actions.

Each action is one of:
- {"action":"add", "title":"...", "startTime":"HH:MM", "endTime":"HH:MM", "category":"work|study|personal|health|other", "repeat":"none|daily|weekly", "notes":"..."}
- {"action":"update", "id":"<existing item id>", "title?":"...", "startTime?":"HH:MM", "endTime?":"HH:MM", "category?":"...", "repeat?":"..."}
- {"action":"delete", "id":"<existing item id>"}

Rules:
- Times are 24h HH:MM. Resolve "9 pm" -> "21:00", "8 am" -> "08:00".
- If the user says "X to Y", treat as start->end. If reversed (e.g. "9 pm to 8 am"), wrap by ending 23:59 (we can't span midnight; cap at 23:59).
- Pick the best category. Default to "personal" if unsure.
- repeat: use "daily" if user says daily/every day, "weekly" for weekly, otherwise "none".
- Only emit update/delete when the user clearly refers to an existing item by name or time.
- Title should be concise (e.g. "Study AI engineering").

Current date: ${dateLabel ?? "today"}.
Existing items today:
${existing}`;

    const body = {
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      tools: [{
        type: "function",
        function: {
          name: "apply_schedule_actions",
          description: "Apply a batch of add/update/delete actions to the user's daily schedule.",
          parameters: {
            type: "object",
            properties: {
              actions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    action: { type: "string", enum: ["add", "update", "delete"] },
                    id: { type: "string" },
                    title: { type: "string" },
                    startTime: { type: "string" },
                    endTime: { type: "string" },
                    category: { type: "string", enum: ["work", "study", "personal", "health", "other"] },
                    repeat: { type: "string", enum: ["none", "daily", "weekly"] },
                    notes: { type: "string" },
                  },
                  required: ["action"],
                },
              },
              message: { type: "string", description: "Short confirmation to show the user." },
            },
            required: ["actions", "message"],
          },
        },
      }],
      tool_choice: { type: "function", function: { name: "apply_schedule_actions" } },
    };

    const resp = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const t = await resp.text();
      if (resp.status === 429) return new Response(JSON.stringify({ error: "Rate limit hit, try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (resp.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted. Add funds in Settings → Workspace → Usage." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      console.error("AI gateway error:", resp.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const data = await resp.json();
    const call = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!call) {
      return new Response(JSON.stringify({ actions: [], message: data.choices?.[0]?.message?.content ?? "No actions." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const parsed = JSON.parse(call.function.arguments);
    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("schedule-ai error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
