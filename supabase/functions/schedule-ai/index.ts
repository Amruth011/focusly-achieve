// Focusly AI agent — translates natural language into structured actions
// for tasks, schedule, daily logs, and trackers.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const {
      prompt,
      currentItems = [],
      currentTasks = [],
      currentLogs = [],
      currentTrackers = [],
      dateLabel,
      currentSection,
    } = await req.json();

    if (typeof prompt !== "string" || !prompt.trim()) {
      return new Response(JSON.stringify({ error: "Prompt is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const existing = currentItems.map((i: any) =>
      `- [${i.id}] "${i.title}" ${i.startTime}-${i.endTime} (${i.category}, repeat:${i.repeat})`
    ).join("\n") || "(none)";

    const tasksList = currentTasks.map((t: any) =>
      `- [${t.id}] "${t.title}" (${t.priority}, ${t.status})`
    ).join("\n") || "(none)";

    const logsList = currentLogs.map((l: any) =>
      `- [${l.id}] ${l.date} (${l.category}) "${l.title}"`
    ).join("\n") || "(none)";

    const trackersList = currentTrackers.map((t: any) =>
      `- [${t.id}] "${t.name}" (${t.kind}${t.target ? `, target ${t.target} ${t.unit ?? ""}` : ""})`
    ).join("\n") || "(none)";

    const sectionHint = currentSection
      ? `\nThe user is currently on the "${currentSection}" page. Prefer actions for that section unless the prompt clearly targets another area.`
      : "";

    const system = `You are Focusly's AI agent. You MUST translate the user's request into one or more structured actions via the apply_actions tool. Never just acknowledge — always emit the matching action(s).

Allowed action values (use these EXACT strings — no synonyms):
SCHEDULE (Daily Tracker):
- "add_schedule"     → required: title, startTime, endTime. optional: category, repeat, notes
- "update_schedule"  → required: id. optional: title, startTime, endTime, category, repeat, notes
- "delete_schedule"  → required: id
TASKS:
- "add_task"         → required: title. optional: priority, note
- "delete_task"      → required: id
- "complete_task"    → required: id
DAILY LOG:
- "add_log"          → required: title. optional: body, category ("daily"|"status"|"log"|"longterm"), mood (1-5), tags (string[])
- "delete_log"       → required: id
TRACKERS:
- "log_tracker"      → required: trackerId or name. optional: value (number, for count trackers), status ("none"|"partial"|"done", for binary), note

Rules:
- Times MUST be 24h "HH:MM" (e.g. "6 am" → "06:00", "9 pm" → "21:00"). Never omit startTime/endTime for add_schedule.
- Default category: personal. Default priority: medium. Default repeat: none. Default log category: daily.
- Only update/delete when user clearly refers to an existing item by name or time.
- Keep titles short (1-3 words).
${sectionHint}

Current date: ${dateLabel ?? "today"}.

Schedule items today:
${existing}

Tasks:
${tasksList}

Daily logs (recent):
${logsList}

Trackers:
${trackersList}`;

    const body = {
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      tools: [{
        type: "function",
        function: {
          name: "apply_actions",
          description: "Apply a batch of actions to the user's tasks, schedule, daily logs, and trackers.",
          parameters: {
            type: "object",
            properties: {
              actions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    action: { type: "string", enum: [
                      "add_schedule","update_schedule","delete_schedule",
                      "add_task","delete_task","complete_task",
                      "add_log","delete_log",
                      "log_tracker",
                    ] },
                    id: { type: "string" },
                    trackerId: { type: "string" },
                    name: { type: "string" },
                    title: { type: "string" },
                    body: { type: "string" },
                    startTime: { type: "string" },
                    endTime: { type: "string" },
                    category: { type: "string" },
                    repeat: { type: "string", enum: ["none", "daily", "weekly"] },
                    priority: { type: "string", enum: ["low", "medium", "high"] },
                    mood: { type: "number" },
                    tags: { type: "array", items: { type: "string" } },
                    value: { type: "number" },
                    status: { type: "string", enum: ["none", "partial", "done"] },
                    notes: { type: "string" },
                    note: { type: "string" },
                  },
                  required: ["action"],
                },
              },
              message: { type: "string", description: "Short friendly confirmation to show the user." },
            },
            required: ["actions", "message"],
          },
        },
      }],
      tool_choice: { type: "function", function: { name: "apply_actions" } },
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
