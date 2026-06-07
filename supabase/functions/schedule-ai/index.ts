// Focusly Achieve AI agent — translates natural language into structured actions
// for tasks, schedule, daily logs, trackers, projects, notes, goals, key notes.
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
      currentProjects = [],
      currentNotes = [],
      currentWishes = [],
      currentKeyNotes = [],
      dateLabel,
      currentSection,
    } = await req.json();

    if (typeof prompt !== "string" || !prompt.trim()) {
      return new Response(JSON.stringify({ error: "Prompt is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fmt = (arr: any[], render: (x: any) => string) =>
      arr.length ? arr.map(render).join("\n") : "(none)";

    const existing = fmt(currentItems, (i: any) =>
      `- [${i.id}] "${i.title}" ${i.startTime}-${i.endTime} (${i.category}, repeat:${i.repeat})`);
    const tasksList = fmt(currentTasks, (t: any) => `- [${t.id}] "${t.title}" (${t.priority}, ${t.status})`);
    const logsList = fmt(currentLogs, (l: any) => `- [${l.id}] ${l.date} (${l.category}) "${l.title}"`);
    const trackersList = fmt(currentTrackers, (t: any) =>
      `- [${t.id}] "${t.name}" (${t.kind}${t.target ? `, target ${t.target} ${t.unit ?? ""}` : ""})`);
    const projectsList = fmt(currentProjects, (p: any) => `- [${p.id}] "${p.title}" (${p.status})`);
    const notesList = fmt(currentNotes, (n: any) => `- [${n.id}] "${n.title}"`);
    const wishesList = fmt(currentWishes, (w: any) => `- [${w.id}] "${w.name}" (${w.category})`);
    const keyNotesList = fmt(currentKeyNotes, (k: any) => `- [${k.id}] "${k.title}"`);

    const sectionHint = currentSection
      ? `\nThe user is currently on the "${currentSection}" page. Strongly prefer actions for that section. e.g. if on "Projects", "add lumina" means add_project with title "lumina" — NOT add_task.`
      : "";

    const system = `You are Focusly Achieve's AI agent. Translate the user's request into one or more structured actions via the apply_actions tool. Always emit the matching action(s) — never just acknowledge.

Allowed actions (use these EXACT strings):
SCHEDULE (Daily Tracker):
- "add_schedule"     → required: title, startTime, endTime. optional: category, repeat, notes
- "update_schedule"  → required: id. optional: title, startTime, endTime, category, repeat, notes
- "delete_schedule"  → required: id
TASKS:
- "add_task"         → required: title. optional: priority, note
- "delete_task"      → required: id
- "complete_task"    → required: id
DAILY LOG:
- "add_log"          → required: title. optional: body, category ("daily"|"status"|"log"|"longterm"), mood (1-5), tags
- "delete_log"       → required: id
TRACKERS:
- "log_tracker"      → required: trackerId or name. optional: value (count), status (binary), note
PROJECTS:
- "add_project"      → required: title. optional: description, status ("active"|"paused"|"done")
- "delete_project"   → required: id
NOTES:
- "add_note"         → required: title. optional: body
- "delete_note"      → required: id
GOALS (long-term aspirations with a target + deadline):
- "add_goal"         → required: name. optional: target (string e.g. "42km", "12 books"), deadline (YYYY-MM-DD), why (motivation), category, link, priority (boolean)
- "delete_goal"      → required: id
KEY NOTES:
- "add_keynote"      → required: title, text
- "delete_keynote"   → required: id

Rules:
- Times MUST be 24h "HH:MM". Never omit startTime/endTime for add_schedule.
- Defaults: schedule category=personal, task priority=medium, repeat=none, log category=daily, project status=active.
- Keep titles short.
- Use the current section as the strongest hint when the verb is ambiguous (e.g. "add X" on Projects → add_project).
${sectionHint}

Current date: ${dateLabel ?? "today"}.

Schedule today:
${existing}

Tasks:
${tasksList}

Projects:
${projectsList}

Notes:
${notesList}

Goals:
${wishesList}

Key Notes:
${keyNotesList}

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
          description: "Apply a batch of actions across Focusly Achieve modules.",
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
                      "add_project","delete_project",
                      "add_note","delete_note",
                      "add_goal","delete_goal",
                      "add_keynote","delete_keynote",
                    ] },
                    id: { type: "string" },
                    trackerId: { type: "string" },
                    name: { type: "string" },
                    title: { type: "string" },
                    body: { type: "string" },
                    text: { type: "string" },
                    description: { type: "string" },
                    link: { type: "string" },
                    startTime: { type: "string" },
                    endTime: { type: "string" },
                    category: { type: "string" },
                    repeat: { type: "string", enum: ["none","daily","weekly"] },
                    priority: { type: "string" },
                    mood: { type: "number" },
                    tags: { type: "array", items: { type: "string" } },
                    value: { type: "number" },
                    status: { type: "string" },
                    notes: { type: "string" },
                    note: { type: "string" },
                    target: { type: "string" },
                    deadline: { type: "string" },
                    why: { type: "string" },
                  },
                  required: ["action"],
                },
              },
              message: { type: "string", description: "Short friendly confirmation." },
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
