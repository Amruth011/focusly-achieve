# UI polish
- [x] Refine shared colors, typography, cards, and dialogs.
- [x] Improve navigation, screen spacing, and budget card visibility.
- [x] Verify presentation with sample data in both themes and run existing budget tests (7 passed).

## Unified voice and budget accuracy pass (2026-12-09)
- [ ] Replace browser dictation with captured audio and app-invoked high-accuracy transcription; preserve transcript review before execution.
- [ ] Make budget categories easy to edit, rename, and delete from settings and entry selection; safely reassign historical entries.
- [ ] Consolidate same-day matching expense rows with sum breakdown and targeted Undo; accept simple arithmetic in amount fields.
- [ ] Restrict agent-created budget entries to existing categories unless the user explicitly creates one.
- [ ] Add focused tests, verify build/runtime, deploy changed Edge Functions, and commit the complete pass.

# Audit for improvement (2026-10-23)
Findings from full UI + feature/data audit. Ranked by user impact.

## Data reliability (highest)
- [ ] Saves can fail silently: 500 ms delayed save, no retry, no error notice when a save fails or the app closes mid-save (src/lib/store.tsx:272-300).
- [ ] Sync conflicts: two devices editing can overwrite each other or resurrect deleted items (src/lib/store.tsx:109-134, 269-286).
- [ ] Undo after AI actions restores whole collections and can erase changes made meanwhile (src/components/focusly/FloatingAgent.tsx:647-720).
- [ ] Move to Vault drops details (due date, priority, tags, subtasks) and truncates long content (src/lib/vaultMove.tsx:28-40).
- [ ] Masterplan stays device-only — not synced to the account (src/lib/store.tsx:78-100).

## Correctness
- [ ] Reminders stop firing after midnight in an open tab; fired list never rotates by day (src/components/focusly/NotificationBell.tsx:47-135).
- [ ] Repeating schedule edits don't migrate items between one-off and repeat collections; delete removes whole series without asking (FloatingAgent.tsx:582-610).
- [ ] Widget feed lookup/insert/save errors are swallowed; setup controls silently disabled (WidgetsView.tsx:46-83, 327-334).

## Destructive actions
- [ ] Deleting a project instantly deletes its tasks — no confirm, no undo (ProjectsView.tsx:49-53, 142).
- [ ] Daily log delete has no confirmation or undo (DailyLogView.tsx:63, 212).
- [ ] AI dedupe drops duplicates without merging notes/subtasks/status.

## Touch, keyboard & accessibility
- [ ] Card click targets are pointer-only divs across Tasks/Notes/Projects/KeyNotes/DailyTracker (no keyboard activation).
- [ ] Edit/delete buttons hidden until hover — invisible on touch; hit areas small.
- [ ] Missing labels: AI prompt box, Masterplan form labels, color swatches; budget custom-date inputs remove focus ring.

## UI consistency
- [ ] Card surfaces differ per view; consolidate into shared SectionCard/StatCard primitives and drop broad CSS overrides (src/index.css:201-203).
- [ ] Empty states don't separate "nothing yet" from "no search results".
- [ ] Mobile: daily schedule rows cramped (80px gutter + action cluster at 320px).

## Backlog (previously deferred, do not re-propose until user picks)
- Vault client-side encryption; recurring tasks + reminders; offline mode; trash/undo.
