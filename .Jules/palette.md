## 2026-11-06 - Missing ARIA Labels on Icon-Only Buttons
**Learning:** Discovered a specific accessibility anti-pattern across the application where `title` attributes were incorrectly used instead of `aria-label` for icon-only buttons, rendering them un-navigable and contextless for screen readers.
**Action:** When working on UI components in this application, specifically check and ensure all icon-only interactive elements use `aria-label` alongside or instead of `title`.
