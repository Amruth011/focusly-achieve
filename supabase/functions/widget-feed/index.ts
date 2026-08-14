import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

const todayKey = (tzOffsetMin: number) =>
  new Date(Date.now() - tzOffsetMin * 60_000).toISOString().slice(0, 10)

interface Line { text: string; sub?: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const url = new URL(req.url)
  const token = (url.searchParams.get('token') ?? '').trim()
  const format = (url.searchParams.get('format') ?? 'text').toLowerCase()
  const tzOffset = Number(url.searchParams.get('tz') ?? '0')

  const textHeaders = {
    ...corsHeaders,
    'Content-Type': format === 'json' ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
  }

  if (!/^[A-Za-z0-9_-]{16,80}$/.test(token)) {
    return new Response('Invalid or missing token', { status: 400, headers: textHeaders })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )

  const { data: feed, error: feedErr } = await supabase
    .from('widget_feeds')
    .select('user_id, sections, headline')
    .eq('token', token)
    .maybeSingle()

  if (feedErr) {
    return new Response('Feed lookup failed', { status: 500, headers: textHeaders })
  }
  if (!feed) {
    return new Response('Feed not found', { status: 404, headers: textHeaders })
  }

  const { data } = await supabase
    .from('user_data')
    .select('tasks, trackers, wishes, schedule')
    .eq('user_id', feed.user_id)
    .maybeSingle()

  const sections = (feed.sections ?? {}) as Record<string, boolean>
  const today = todayKey(isFinite(tzOffset) ? tzOffset : 0)
  const dow = new Date(Date.now() - (isFinite(tzOffset) ? tzOffset : 0) * 60_000).getUTCDay()

  const tasks = (data?.tasks ?? []) as any[]
  const trackers = (data?.trackers ?? []) as any[]
  const wishes = (data?.wishes ?? []) as any[]
  const schedule = (data?.schedule ?? {}) as any

  const out: { title: string; lines: Line[] }[] = []

  if (sections.tasks !== false) {
    const open = tasks.filter((t) => t?.status !== 'done')
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today)
    const dueToday = open.filter((t) => t.dueDate === today)
    const rest = open.filter((t) => !t.dueDate || t.dueDate > today)
    const lines: Line[] = [
      ...overdue.slice(0, 4).map((t) => ({ text: t.title, sub: 'overdue' })),
      ...dueToday.slice(0, 5).map((t) => ({ text: t.title, sub: 'today' })),
      ...rest.slice(0, Math.max(0, 6 - overdue.length - dueToday.length)).map((t) => ({ text: t.title })),
    ]
    if (lines.length) out.push({ title: 'Tasks', lines: lines.slice(0, 8) })
  }

  if (sections.schedule !== false) {
    const items = [
      ...((schedule.days?.[today] ?? []) as any[]),
      ...(((schedule.recurring ?? []) as any[])
        .filter((s) =>
          s.repeat === 'daily' ||
          (s.repeat === 'weekly' && (!s.anchorDate || new Date(s.anchorDate).getDay() === dow)) ||
          (s.repeat === 'custom' && (s.customDays ?? []).includes(dow)))
        .filter((s) => !(s.pausedDates ?? []).includes(today))),
    ].sort((a, b) => String(a.startTime ?? '').localeCompare(String(b.startTime ?? '')))
    const lines: Line[] = items.slice(0, 6).map((s) => ({ text: s.title, sub: s.startTime }))
    if (lines.length) out.push({ title: "Today's plan", lines })
  }

  if (sections.habits !== false) {
    const lines: Line[] = trackers.slice(0, 6).map((tr) => {
      const e = tr.entries?.[today]
      const done = tr.kind === 'count'
        ? `${e?.value ?? 0}/${tr.target ?? 1}`
        : e?.status === 'done' ? 'done' : e?.status === 'partial' ? 'partial' : '—'
      return { text: `${tr.emoji ? tr.emoji + ' ' : ''}${tr.name}`, sub: done }
    })
    if (lines.length) out.push({ title: 'Habits', lines })
  }

  if (sections.goals !== false) {
    const lines: Line[] = wishes.filter((w) => !w.acquired).slice(0, 4).map((w) => ({ text: w.name, sub: w.deadline }))
    if (lines.length) out.push({ title: 'Goals', lines })
  }

  const headline = (feed.headline ?? '').trim() || 'Focusly Achieve'
  const dateLabel = new Date(Date.now() - (isFinite(tzOffset) ? tzOffset : 0) * 60_000)
    .toUTCString().slice(0, 11)

  if (format === 'json') {
    return new Response(JSON.stringify({ headline, date: today, sections: out, updatedAt: new Date().toISOString() }), { headers: textHeaders })
  }

  const body = out
    .map((s) => `${s.title.toUpperCase()}\n` + s.lines.map((l) => `• ${l.text}${l.sub ? ` — ${l.sub}` : ''}`).join('\n'))
    .join('\n\n')

  const text = `${headline}\n${dateLabel}\n\n${body || 'Nothing scheduled. Enjoy the calm.'}\n\nUpdated ${new Date().toISOString().slice(11, 16)} UTC`
  return new Response(text, { headers: textHeaders })
})
