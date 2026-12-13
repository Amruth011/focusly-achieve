# UI architecture
- Keep shared visual styling in semantic CSS tokens and shared UI primitives so every feature stays consistent in both themes.
- Keep navigation independently scrollable and dialogs viewport-bounded so controls remain reachable on smaller screens.
- Keep speech transcript reconciliation in a small tested utility so provisional recognition updates cannot replace confirmed words.
- Capture voice in the browser, transcribe it in an authenticated Edge Function through the AI Gateway SDK, and keep user review before executing commands.
- Keep budget category, amount-expression, and consolidation rules in a tested pure utility so UI and Undo use the same logic.