# Editable budgets and movable Ask AI

## Changes
- Add an Edit action to every saved budget entry, including loans.
- Reuse the entry form for editing while preserving loan settlement details and original creation time.
- Make the closed Ask AI launcher draggable across the visible screen on mouse and touch devices.
- Keep the launcher within screen bounds, distinguish dragging from clicking, and remember its position.
- Reset the saved launcher position automatically if it becomes invalid after a screen resize.

## Validation
- Verify adding still creates a new entry and editing updates only the selected entry.
- Verify expense and loan entries can both be edited.
- Verify Ask AI can be dragged without opening accidentally, remains clickable, and does not leave the viewport.
- Confirm the app builds without errors.
