# UI architecture
- Keep shared visual styling in semantic CSS tokens and shared UI primitives so every feature stays consistent in both themes.
- Keep navigation independently scrollable and dialogs viewport-bounded so controls remain reachable on smaller screens.
- Keep speech transcript reconciliation in a small tested utility so provisional recognition updates cannot replace confirmed words.