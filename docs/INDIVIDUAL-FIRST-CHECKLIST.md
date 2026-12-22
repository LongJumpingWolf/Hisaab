# Hisaab: individual-first checklist

**Positioning:** Hisaab is *your money, clearly*. Groups are still here, but they are a feature you reach for, not the front door.

Legend: `[x]` shipped on this branch, `[ ]` to decide or build.

---

## 0. Product decisions to make first (they change everything below)

- [ ] **One-line promise.** Current copy: "Your money, clearly. Track what you spend, keep to a budget, and split with friends when you need to." Keep, or sharper?
- [ ] **Who is the primary user?** (a) a student or early-career person with a monthly allowance, (b) a salaried person with subscriptions, (c) a freelancer with irregular income. Features below are tagged for each.
- [x] **Month model (decided for now: calendar month).** Home, Spending and Insights now use the calendar month so "safe per day" and subscriptions line up. Revert is a one-line change in `inMonth()`. Previously "Spent" was a rolling 30 days. Most people think in calendar months (salary day to salary day). Pick: rolling 30 / calendar month / custom start day.
- [ ] **Income.** Track it (net cash-flow) or stay spend-only? Spend-only is simpler and avoids "bank app" expectations.
- [ ] **Bank/SMS import.** Out of scope for privacy and trust, or a later opt-in feature? (Recommendation: CSV import first, nothing automatic.)
- [ ] **Name of the 1:1 feature.** "Friends", "People", "Khata"? Decide the word before building the UI.

## 1. Shipped in this pass (phase 1: re-centre the app)

- [x] Home is now personal-first: greeting, quick actions, spending + budget hero, Today and Daily average, recent activity.
- [x] Group balances demoted to one compact "With friends" card (or a "Split with friends" prompt when you have none).
- [x] New **Groups** tab holds everything group-related (balances, invites, group list, new group). Back from a group returns to it.
- [x] Navigation: Home, Spending, Insights, Groups, Settings.
- [x] **Add expense defaults to Personal** everywhere except from inside a group (previously it remembered the last group).
- [x] After saving a personal expense you land on Home and see it immediately.
- [x] Sign-in copy and value points rewritten around your wallet and optional splitting.
- [x] Visual system v2 (tokens, elevation, motion, dark mode) shared across every screen.
- [x] **Coral direction** (chosen from `design-directions.html`): giant spend number on a coral cap, Today and Safe-per-day tiles, floating pill navigation with Add in the middle, coral amount block with a live "safe per day" effect, Insights as blocks sized by spend.

## 2. Remove or quietly demote

- [ ] Settings/onboarding text that assumes groups ("host", "invite" wording) shown to people with no groups.
- [ ] "Scan bill" currently pushes you toward splitting; make personal logging the default result and "split it" an option after the scan.
- [ ] Group "spot" announcement banner on Home (only show inside the group or on the Groups tab).
- [ ] Anything that appears on Home when you have zero groups other than the optional "Split with friends" prompt.

## 3. Individual features: gaps found in the engine

The core currently supports only `personalAdd`, `personalDelete`, `personalBudget`. These are the biggest holes:

- [x] **Edit an expense** (title, amount, category, payment mode, date and time) from the Spending history.
- [x] **Choose a date / backdate** in Add expense (Today, Yesterday, or pick a date); the past only, up to 5 years.
- [ ] **Notes and tags** on an expense (optional field, searchable).
- [ ] **Per-category budgets** (e.g. Food ₹6,000) with the same green/amber/red states as the overall budget.
- [ ] **Calendar-month view** and month picker (see section 0). Includes previous-month comparison ("12% less than last month").
- [x] **Safe to spend per day** on Home, and a live "safe per day A to B" line while adding an expense.
- [x] **Recurring expenses and subscriptions** (rent, Netflix, SIP): monthly, weekly or yearly; due charges are logged automatically on their date; pause, resume, edit, delete; "Coming up" on Home; catch-up if you were away. Engine in `core.js` (`tick`), tests in `tests/recurring.test.js`.
- [ ] **Income entries** (if decided): salary, pocket money, refunds; savings rate in Insights.
- [ ] **Savings goals / buckets** (trip fund, laptop) with progress.
- [ ] **Search and filters** for your own history (category, date range, amount, text).
- [x] **Undo** after delete (toast with Undo for 5 seconds), also after a type-to-add.
- [x] **Type-to-add:** "zomato 349 dinner yesterday upi" is parsed (amount, category, mode, date). [ ] Repeat-last and favourites still to do.
- [x] **Export:** monthly statement as PDF and CSV. [ ] CSV import still to do.
- [ ] **Receipt vault:** attach photo to personal expenses (field already exists) and browse them.
- [ ] **Weekly summary** screen/notification: spent, top category, vs last week.
- [ ] **Reminders:** "log today's spending" at a chosen time (opt-in).
- [ ] **Multi-currency** (travel) with a fixed rate per entry.

## 4. Friends, but individual-centric (keep it, don't lead with it)

- [ ] **Person-to-person ledger** without creating a group: "Riya owes me ₹400" in two taps (IOU / lent / borrowed). Most groups are really just two people.
- [ ] **People screen** listing everyone you share money with and one net number per person across all groups.
- [ ] Group balances appear in your personal totals only as *your share* (already true); make this obvious in Insights.
- [ ] Settle-up stays UPI-based; keep the "Got it" confirmation flow.
- [ ] Group creation is reachable from Home "Split" and the Groups tab, never forced.

## 5. Insights and wallet polish

- [ ] Insights opens on *you*: trends over time (weekly bars), top categories, biggest expenses, streak of under-budget days.
- [ ] Separate "personal" vs "group share" colour/label in charts (data already tagged).
- [ ] Empty states for a brand-new user: first-expense nudge, sample budget chips (₹10k / 20k / 30k).
- [ ] First-run onboarding: pick budget → log first expense → optional "invite friends later".

## 6. Data, privacy and trust

- [ ] State plainly in-app: personal wallet is visible only to you (exists in Wallet; repeat on Home footer or Settings).
- [ ] Backups/export of personal data (server already has a backup cron; surface a user-facing export).
- [ ] Account deletion removes personal wallet too.
- [ ] Decide analytics policy (none by default is a good selling point).

## 7. Engineering checklist per feature

- [ ] Add the operation to `core.js` (validation first, then mutate), so it runs on server and in offline demo.
- [ ] Add limits (`LIM`) and input cleaning for any new field.
- [ ] Server route/permissions check (personal data only for its owner).
- [ ] Demo seed data covering the new feature.
- [ ] Empty, loading, error and over-budget states in light and dark.
- [ ] Large-text and reduced-motion check; 44px minimum touch targets.
- [ ] Test on 360px phone, 390px phone, tablet and desktop rail layout.
- [ ] Add unit tests for money maths (integer paise only, no floats).

## 8. Suggested order

1. **Phase 2 (trust the data):** edit expense, backdate, undo delete, search/filter.
2. **Phase 3 (feel personal):** calendar month, per-category budgets, safe-to-spend, recurring.
3. **Phase 4 (growth):** person-to-person ledger, weekly summary, CSV export/import, goals.

---

## 9. Phase 3 (this pass): statement, forecast, type-to-add

Weighting decided up front, so effort matched importance:

| Weight | Feature | Notes |
|---|---|---|
| Flagship | Monthly **Statement**: in-app report, PDF, CSV | Month picker, total, daily average, vs last month, category split, payment-mode split, day-by-day chart with budget line, biggest expenses, every transaction with date and time, totals |
| Flagship | **Type-to-add** on Home | Rules-based parser (`Core.parseQuick`), confirm card, two Enters to save |
| Flagship | **Month-end forecast** | Pace of non-subscription spend plus recurring charges still due (`Core.forecastMonth`) |
| Solid | Pattern cards in Insights | Daily spend vs last month, weekday pattern, under-budget streak, biggest expense, average |
| Solid | **Payment mode** (UPI, Card, Cash, Other) | On expenses, subscriptions, statement and CSV |
| Solid | Edit and backdate | `personalUpdate`, `personalAdd` with `ts` |
| Quiet | Undo toast | Restores the expense with its original date |
| Quiet | Mode breakdown, CSV | Part of the statement |

Not built yet (lower weight): per-category budgets, search/filter in Spending, notes on expenses, favourites and repeat-last, CSV import, share-sheet for the PDF, text-selectable PDF (pages are images so the rupee sign prints everywhere).

---

## 10. Smart safe-to-spend, saving goals, Pip the buddy, and the dictionary parser

- **Safe to spend (algorithm, `Core.safeSpend`).** Free money = budget - spent - subscriptions still due - goal set-asides. Days before you started tracking count at the budget's fair daily share (so a new account cannot look rich; there is a switch). Today's cap = free money x today's weight / total weight of the days left, using your weekday habits over 56 days. A feasibility check compares the per-day figure with your usual day. Every number is explained in the "how this is worked out" sheet.
- **Saving goals** (`goalAdd/Update/Contribute/Delete`): target, optional date or fixed monthly amount; the monthly set-aside is taken out of what you can spend. Statuses: on track, behind, reached, missed.
- **Pip the money buddy**: five moods (calm, happy, worried, sad, celebrating) in vector SVG with CSS animation. Warnings when a purchase takes you over today's limit, the month, or endangers a goal; rewards for contributions, goals reached, a month finished under budget, and streaks; a sad moment when a goal misses its date.
- **Dictionary parser** (`public/smart.js`): about 3,700 terms (merchants, dishes, services, Hinglish), fuzzy matching, number words in English and Hinglish, dates, payment modes. Held-out corpus of 270 phrases (written before the dictionary): 97.8% fully right on first run, 100% after fixing the 6 bugs it exposed (so the real figure is somewhere between). Typo robustness 97%.

Still to do: vector bento statement PDF (selectable text, drawn charts), bento in-app statement, tags saved on expenses, chosen artwork on the statement cover.
