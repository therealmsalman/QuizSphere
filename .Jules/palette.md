## 2024-10-29 - Missing ARIA labels on Icon-only buttons
**Learning:** Found a recurring accessibility issue where action buttons using only `lucide-react` icons and a `title` tooltip were completely missing `aria-label` attributes for screen readers.
**Action:** Always ensure that icon-only buttons receive an explicit `aria-label` attribute matching or expanding upon the visual `title` tooltip, especially when interacting with interactive page elements (moving items, duplicating, archiving, deleting).
