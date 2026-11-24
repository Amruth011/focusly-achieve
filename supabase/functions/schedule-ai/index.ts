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
      currentMasterplan = [],
      currentLogs = [],
      currentTrackers = [],
      currentProjects = [],
      currentNotes = [],
      currentWishes = [],
      currentKeyNotes = [],
      conversationHistory = [],
      context = {},
      masterplanDate,
      dateLabel,
      currentSection,
      budgetCategories = [],
      todayISO,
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
    const tasksList = fmt(currentTasks, (t: any) => `- [${t.id}] "${t.title}" (${t.priority}, ${t.status}${t.projectId ? `, project:${t.projectId}` : ""}${t.subtasks?.length ? `, subtasks:${t.subtasks.map((s: any) => `"${s.title}"`).join(" | ")}` : ""})`);
    const masterplanList = fmt(currentMasterplan, (t: any) => `- [${t.id}] "${t.title}" (${t.scheduled}h/day${t.emoji ? `, ${t.emoji}` : ""})`);
    const logsList = fmt(currentLogs, (l: any) => `- [${l.id}] ${l.date} (${l.category}) "${l.title}"`);
    const trackersList = fmt(currentTrackers, (t: any) =>
      `- [${t.id}] "${t.name}" (${t.kind}${t.target ? `, target ${t.target} ${t.unit ?? ""}` : ""})`);
    const projectsList = fmt(currentProjects, (p: any) => `- [${p.id}] "${p.title}" (${p.status})`);
    const notesList = fmt(currentNotes, (n: any) => `- [${n.id}] "${n.title}"`);
    const wishesList = fmt(currentWishes, (w: any) => `- [${w.id}] "${w.name}" (${w.category})`);
    const keyNotesList = fmt(currentKeyNotes, (k: any) => `- [${k.id}] "${k.title}"`);
    const recentHistory = fmt(conversationHistory, (h: any) => `${h.role}: ${h.text}`);
    const contextHint = [
      context?.lastProjectName ? `Last referenced project: "${context.lastProjectName}" (${context.lastProjectId ?? "unknown id"})` : "",
      context?.lastTaskTitle ? `Last referenced task: "${context.lastTaskTitle}" (${context.lastTaskId ?? "unknown id"})` : "",
    ].filter(Boolean).join("\n") || "(none)";

    const sectionHint = currentSection
      ? `\nThe user is currently on the "${currentSection}" page. Strongly prefer actions for that section. e.g. if on "Projects", "add lumina" means add_project with title "lumina" — NOT add_task.`
      : "";

    const system = `You are Focusly Achieve's AI agent. Translate the user's request into one or more structured actions via the apply_actions tool. Always emit the matching action(s) — never just acknowledge.

Allowed actions (use these EXACT strings):
MASTERPLAN (Month Masterplan inside Tracker):
- "add_masterplan_task"    → required: title. optional: scheduled (hours/day), emoji, resources
- "update_masterplan_task" → required: id. optional: title, scheduled (hours/day), emoji, resources
- "delete_masterplan_task" → required: id
- "log_masterplan"         → required: id. optional: hours, date
- "set_masterplan_cell"    → required: id. optional: hours, date
SCHEDULE (Daily Tracker):
- "add_schedule"     → required: title, startTime, endTime. optional: category, repeat, notes
- "update_schedule"  → required: id. optional: title, startTime, endTime, category, repeat, notes
- "delete_schedule"  → required: id
TASKS:
- "add_task"         → required: title. optional: priority, note, projectId, projectName (use projectName when user says "inside <project>" or "to <project>"; match against existing projects list)
- "delete_task"      → required: id
- "complete_task"    → required: id
- "add_subtask"      → required: taskId or taskTitle, title or titles[]. optional: projectId, projectName
- "remove_duplicate_tasks" → optional: projectId or projectName. Removes repeated task titles only, never projects.
DAILY LOG:
- "add_log"          → required: title. optional: body, category ("daily"|"status"|"log"|"longterm"), mood (1-5), tags
- "delete_log"       → required: id
TRACKERS:
- "add_tracker"      → required: name. optional: kind ("count"|"binary"), target, unit, emoji
- "delete_tracker"   → required: trackerId or name
- "log_tracker"      → required: trackerId or name. optional: value (count), status (binary), note
PROJECTS:
- "add_project"      → required: title. optional: description, status ("active"|"paused"|"done")
- "delete_project"   → required: id and confirmDeleteProject=true. Only use when the user clearly says delete/remove the whole project.
- "remove_duplicate_projects" → optional: title. Merges duplicate projects by same title and preserves tasks by moving them to the kept project.
NOTES:
- "add_note"         → required: title. optional: body
- "delete_note"      → required: id
GOALS (long-term aspirations with a target + deadline):
- "add_goal"         → required: name. optional: target (string e.g. "42km", "12 books"), deadline (YYYY-MM-DD), why (motivation), category, link, priority (boolean)
- "delete_goal"      → required: id
BUDGET (money):
- "add_budget_entry" → required: amount (number), entryKind ("expense"|"income"|"savings"|"borrowed"|"lent"), category, date (YYYY-MM-DD). optional: note (what it was for, e.g. "snacks"), counterparty (person name for borrowed/lent)
  Pick category from Budget categories list (closest match: snacks/lunch/chai→Food, petrol/bus/auto/travel→Transport). Default entryKind=expense. "received/got/salary"→income.
  One spoken sentence with several amounts MUST produce one add_budget_entry per amount. A date said once applies to every amount after it until another date is said.
  BUDGET EXTRACTION RULES (follow strictly):
  1. amount: the number only (no currency). "1.5k"=1500, "2 lakh"=200000.
  2. category: the CLOSEST existing budget category. Only invent a new one if nothing fits.
  3. date: YYYY-MM-DD. "today"/no date = today; "yesterday", "last Monday", "15th" resolved from current date.
  4. note: ALWAYS fill it with the specific item/purpose the user said, in their words (e.g. "snacks", "Uber to airport", "chai with Ravi", "electricity bill"). Never leave note empty when the user described what it was for. Never just repeat the category name if a more specific detail was given. Include extra details (place, person, payment method like UPI/cash/card) in the note.
  5. entryKind: spent/paid/bought→expense; received/got/salary/refund/credited→income; saved/put aside/invested→savings; "borrowed from X"/"X gave me loan"→borrowed with counterparty X; "lent/gave X loan"/"X borrowed from me"→lent with counterparty X. "returned borrowed money to X" → expense with note "Loan repaid to X".
  6. Never merge two amounts into one entry; never drop an amount.
  7. When the prompt looks like speech-to-text, treat it as a possibly noisy transcript rather than verified wording. Correct grammar, spelling, filler, and obvious homophones only when context makes the intended meaning clear. For example, in a money-and-purpose phrase, "iPad 15 for snacks" can mean "I paid 15 for snacks"; do not make that correction when the user is discussing an iPad device. In a relative-date phrase, a phrase like "erase day" can mean "yesterday" only when the surrounding sentence clearly supports that date.
  8. Keep amounts, dates, currency, names, categories, purposes, and action intent faithful to the user's words. Use the last value when the user clearly corrects themselves ("100, no, 150"). If a key detail has multiple plausible meanings, do not create that item; ask one short clarification in the message. Continue with other clear, independent items.
  9. Never infer a destructive action such as delete from a possible homophone or unclear transcript. The request to delete must be explicit.
  Examples:
  "On 17th November spent 100 on food, 15 on snacks and 80 for travelling by auto" →
    {amount:100,category:"Food",date:"<yr>-11-17",note:"Food"}, {amount:15,category:"Food",date:"<yr>-11-17",note:"Snacks"}, {amount:80,category:"Transport",date:"<yr>-11-17",note:"Travelling by auto"}
  "yesterday got 25000 salary and paid 1200 electricity bill via UPI" →
    {amount:25000,entryKind:"income",category:"Salary" or closest,note:"Salary"}, {amount:1200,category:"Bills",note:"Electricity bill (UPI)"}
  "borrowed 500 from Aman for petrol" → {amount:500,entryKind:"borrowed",counterparty:"Aman",category:"Transport",note:"Petrol"}
  For budget actions, the message MUST list every entry like "✓ ₹100 · Food · 17 Nov · Snacks" one per line.
  If a clear speech correction materially changes meaning, briefly say what you understood (for example, "I understood ‘iPad’ as ‘I paid’ from the expense context") before listing the resulting entry. Do not claim a correction when the meaning was uncertain; ask instead.
NAVIGATION:
- "navigate" → required: section, one of: home, tasks, focus, daily, trackers, schedule, tracker, notes, projects, wishlist, keynotes, budget, widgets. Use when user says open/go to/show/take me to. Can be combined with other actions.
KEY NOTES:
- "add_keynote"      → required: title, text
- "delete_keynote"   → required: id

Rules:
- If the user says masterplan, skill sprint, month plan, sprint tracker, or asks to add hours/items inside Tracker → use MASTERPLAN actions, not schedule/goals/tasks, unless they explicitly ask otherwise.
- For masterplan hours, use decimal hours like 1, 1.5, 0.5.
- resources should be an array of { label, url } objects when provided.
- Times MUST be 24h "HH:MM". Never omit startTime/endTime for add_schedule.
- Defaults: schedule category=personal, task priority=medium, repeat=none, log category=daily, project status=active.
- Keep titles short.
- Use the current section as the strongest hint when the verb is ambiguous (e.g. "add X" on Projects → add_project).
- IMPORTANT: When the user says "add <task> inside/in/to <project>" or is currently viewing a project's tasks, use add_task with projectName set to that project's exact title from the Projects list — do NOT create a new project.
- Maintain conversation context across turns. If the user first names a project (e.g. Lumina), and then says "add them under the project", "inside that", "remove duplicates from it", or gives more task names without a project name, use the last referenced project from Context/Recent conversation.
- Distinguish entities carefully: projects are containers, tasks are work items inside projects, trackers are habits/metrics. "Job hunting" can be a project, while "job tracker" is usually add_tracker unless the user says project.
- Multi-step prompts must produce multiple actions in order. Example: "remove duplicates from Lumina and add Job hunting and Job tracker" should dedupe Lumina tasks/projects, then add the requested project/tracker as separate entities if that is what the wording says.
- Never handle "remove duplicates" by delete_project. Use remove_duplicate_tasks and/or remove_duplicate_projects.
- Do not repeat an existing task/project/tracker with the same title; prefer dedupe or no-op.
${sectionHint}

Current date: ${dateLabel ?? "today"} (ISO ${todayISO ?? "unknown"}). Resolve "17th", "yesterday", "17 November" to exact YYYY-MM-DD in the current year unless a year is said.

Budget categories: ${(budgetCategories as string[]).join(", ") || "Food, Transport, Bills, Shopping, Entertainment, Health, Other"}

Schedule today:
${existing}

Recent conversation:
${recentHistory}

Context:
${contextHint}

Tasks:
${tasksList}

Masterplan items:
${masterplanList}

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
${trackersList}

Masterplan default date for logs/cells: ${masterplanDate ?? "today"}`;

    const body = {
      model: "google/gemini-3-flash-preview",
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
                      "add_masterplan_task","update_masterplan_task","delete_masterplan_task","log_masterplan","set_masterplan_cell",
                      "add_schedule","update_schedule","delete_schedule",
                      "add_task","delete_task","complete_task","add_subtask","remove_duplicate_tasks",
                      "add_log","delete_log",
                      "add_tracker","delete_tracker","log_tracker",
                      "add_project","delete_project","remove_duplicate_projects",
                      "add_note","delete_note",
                      "add_goal","delete_goal",
                      "add_keynote","delete_keynote",
                      "add_budget_entry","navigate",
                    ] },
                    id: { type: "string" },
                    projectId: { type: "string" },
                    projectName: { type: "string" },
                    taskId: { type: "string" },
                    taskTitle: { type: "string" },
                    parentTitle: { type: "string" },
                    trackerId: { type: "string" },
                    name: { type: "string" },
                    title: { type: "string" },
                    titles: { type: "array", items: { type: "string" } },
                    emoji: { type: "string" },
                    body: { type: "string" },
                    text: { type: "string" },
                    description: { type: "string" },
                    resources: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          label: { type: "string" },
                          url: { type: "string" },
                        },
                        required: ["label", "url"],
                      },
                    },
                    link: { type: "string" },
                    startTime: { type: "string" },
                    endTime: { type: "string" },
                    category: { type: "string" },
                    repeat: { type: "string", enum: ["none","daily","weekly"] },
                    priority: { type: "string" },
                    mood: { type: "number" },
                    tags: { type: "array", items: { type: "string" } },
                    value: { type: "number" },
                    kind: { type: "string", enum: ["count", "binary"] },
                    unit: { type: "string" },
                    status: { type: "string" },
                    notes: { type: "string" },
                    note: { type: "string", description: "Specific detail/purpose in the user's words. Required for budget entries when user described the item." },
                    target: { type: "string" },
                    deadline: { type: "string" },
                    why: { type: "string" },
                    hours: { type: "number" },
                    date: { type: "string" },
                    scheduled: { type: "number" },
                    confirmDeleteProject: { type: "boolean" },
                    amount: { type: "number" },
                    entryKind: { type: "string", enum: ["expense","income","savings","borrowed","lent"] },
                    counterparty: { type: "string" },
                    section: { type: "string" },
                  },
                  required: ["action"],
                },
              },
              message: { type: "string", description: "Confirmation that itemizes every action with its key details (amount, category, date, note for budget)." },
            },
            required: ["actions", "message"],
          },
        },
      }],
      tool_choice: { type: "function", function: { name: "apply_actions" } },
    };

    const resp = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Lovable-API-Key": LOVABLE_API_KEY, "X-Lovable-AIG-SDK": "focusly-agent", "Content-Type": "application/json" },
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
