# Hisaab UX and accessibility redesign

## Product promise

Hisaab should make shared money feel simple, predictable and low-stress. A first-time user should be able to create a group, add an expense, understand the resulting balance and record a repayment without reading instructions.

The visual language is calm and restrained: system typography, clear hierarchy, purposeful colour, consistent line icons, generous spacing and subtle feedback. No decorative emoji UI, novelty fonts, cursor effects, parallax or motion for motion's sake.

## Research references

- **Splitwise** is a useful benchmark for broad use cases and mature workflows: groups, recurring bills, multiple payers, split types, cross-group balances, activity history, edit history, exports and payment integrations.
- **Tricount** demonstrates a clear three-step mental model (create a group, add expenses, settle), offline entry, multi-currency, custom splits, receipt photos and spending insights.
- **Spliit** is a useful minimalist/open-source reference for no-account onboarding, simple groups, receipts, advanced splits and reimbursements.
- **WCAG 2.2** is the accessibility baseline. In particular: text contrast, resize/reflow, visible focus, keyboard operation, focus not obscured, and target size. Hisaab aims for touch targets of at least 44 CSS px where practical (above WCAG 2.2 AA's 24 px minimum).
- **Motion** informs the motion system: favour short, interruptible state transitions; use opacity and small transforms; respect the operating-system reduced-motion preference; avoid large spatial movement and parallax for reduced-motion users.
- **React Bits** is a source library of React components. It is a reference for interaction patterns, not a reason to migrate this vanilla-JS PWA or import showy effects into a money utility.

## Design principles

1. **One obvious next action.** The primary action is visually dominant; secondary and destructive actions are quieter.
2. **Progressive disclosure.** Show the common equal split first. Reveal exact, percentage, shares and itemised splits when the user chooses them.
3. **Plain language.** Prefer “Who paid?” and “Who shares this?” over accounting terminology.
4. **Amount-first entry.** Start with the amount, then description, payer and participants. Preserve smart defaults and keep advanced fields optional.
5. **Explain money.** Show the total, each person's share and any unassigned amount before saving. Never use colour alone to communicate owed/owing/settled.
6. **Safe by default.** Confirm irreversible actions, provide undo for reversible changes, retain history and make backups easy to find.
7. **Private by default.** Local-first and offline remain core. Sharing must clearly disclose what is included; UPI IDs should be opt-in, not silently exposed.
8. **Accessible input.** Support keyboard, screen readers, touch, zoom, larger text, high contrast and reduced motion. No essential hover-only interactions.

## Motion system

- Default interaction transitions: approximately 150–220 ms, with restrained easing.
- Animate only state changes that help orientation: tab selection, sheets, list insertion/removal, confirmation and progress updates.
- Prefer opacity and small transform changes; avoid animating layout-heavy properties.
- No autoplay, parallax, cursor trails, 3D tilt, perpetual background motion or celebratory confetti.
- Honour `prefers-reduced-motion` automatically and expose a user override in Settings.
- Motion must never delay a save, block a control or obscure focus.

## Implemented in the first redesign pass

- Replaced display serif typography with the same legible system sans-serif stack used by the rest of the interface.
- Increased contrast of secondary text and strengthened focus indicators.
- Increased common button, input and navigation hit areas.
- Added mobile bottom navigation for group sections, with safe-area spacing.
- Added user preferences for larger text, higher contrast and reduced motion.
- Reduced motion follows the operating-system preference unless the user explicitly overrides it.
- Added keyboard arrow/Home/End navigation for the tablist and a dedicated polite route-announcement region.
- Reordered expense entry so amount is first and focused on opening a new expense.
- Bumped the service-worker cache version so clients receive the new assets.

## Next implementation phases

### Phase 1 — effortless core
- Simplify first-run onboarding; make demo data clearly optional and easy to remove.
- Redesign the expense form into a short default flow with an expandable “More options” area.
- Add duplicate expense and reusable templates.
- Replace destructive monthly wipe as the default with archive-and-start-next-cycle.
- Add a persistent backup/restore entry point and explain local-only storage during onboarding.
- Make UPI IDs opt-in in share/export flows and clearly preview exactly what a share snapshot contains.

### Phase 2 — trust and clarity
- Add expense edit history and clear settlement history.
- Improve pending/confirmed/rejected payment states and partial-payment progress.
- Add safe undo and restore paths for important actions.
- Add a personal overview across groups (“You owe” / “You are owed”).
- Add recurring expenses as reviewable drafts, never silently posted.

### Phase 3 — collaboration
- Offer opt-in sync only after the local experience is stable.
- Add invitations, membership roles, activity feed, conflict handling and notifications.
- Keep offline entry and local access working during outages.

### Phase 4 — India-first usefulness
- Hostel/flat and trip templates.
- Utility bill splitting and recurring rent.
- GST-aware receipt breakdowns and clearer discounts/service-charge handling.
- WhatsApp-friendly summaries and regional-language support.

## Accessibility QA required before claiming conformance

- Keyboard-only walkthrough of every route, form, sheet and destructive flow.
- VoiceOver on iOS and TalkBack on Android for navigation, form labels, errors, live updates and payment status.
- Test text at 200% zoom and narrow viewport widths without loss of content or horizontal page scrolling.
- Measure text and non-text contrast in light, dark and high-contrast modes; verify status is not conveyed by colour alone.
- Test OS reduced-motion on/off and the in-app override.
- Verify sticky mobile navigation never hides the focused control.
- Run automated axe/WCAG checks, then manual checks; automated scans alone are insufficient.
- Regression-test money calculations, splits, partial payments, UPI links, import/export and offline behaviour after every UI change.

## Technical guardrails

- Keep the existing vanilla-JS architecture and Content Security Policy unless a measured need justifies a migration.
- Do not add remote fonts, analytics, tracking or third-party runtime scripts.
- Motion's JavaScript API may be considered only if it can be self-hosted, tree-shaken and kept within the current CSP. CSS/native transitions are preferred for this app.
- React Bits components are React-based; borrow restrained patterns or port a small interaction deliberately rather than converting the app just to use a component.
- Unsloth is for running/fine-tuning local language models, not a UI component or direct coding connector. Do not add an AI runtime to the expense app without a clear user benefit, explicit consent and a privacy review.
- Preserve financial-engine tests and add accessibility tests alongside them; never trade correctness for visual polish.
