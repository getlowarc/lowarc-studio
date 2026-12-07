# LowArc Studio UI rulebook

**Version 2.0**, locked 2026-12-03 and revised through the conversion. Revision log at the bottom.

How the number moves:

- **Major** - a rule changed meaning, was removed, or a kind's one-way-per-job answer changed. Code
  written against the old version may now be wrong.
- **Minor** - rules or a whole kind added. Nothing already written becomes wrong.
- **Patch** - wording, examples, corrected file paths.

Rule numbers never change and are never reused. A retired rule keeps its number and is marked
retired, so `ROW-3` in a comment or a review means the same thing a year from now.

---

One way to do each job. When you need a button, a row, an empty state or a confirmation, there is
exactly one answer here, and this is where you look it up rather than copying whatever the nearest
panel happens to do.

This file is about how to write new UI. It does not describe what the code currently does, or what it
used to do. Migrating the existing code onto these rules had its own guide, which was deleted on
2026-12-07 when that work finished - by design, so there is one place to look rather than two. Its
findings are here: eleven of these rules exist, or changed, because converting the code to them
showed they were wrong.

Rules marked **[auto]** are machine-checkable, and `scripts/ui-check.cjs` checks them. It runs in
CI beside clippy, and `node scripts/ui-check.cjs --self-test` fires every check at a fixture that
breaks it - a rule reporting nothing because its check quietly stopped working looks exactly like a
rule reporting nothing because the code is clean, and that is the only way to tell them apart.

Two of them it can only check in part, and says so rather than guessing:

- **SHP-2** needs to know an element is square, which it can only see when the same rule block sets
  `width` and `height`. A square built from `aspect-ratio`, a parent's grid, or a sibling rule
  reads as unverifiable, and is flagged for a human.
- **STA-4** needs to know which classes are *state*. Reading that as "any class `classList`
  touches" reports a variant swap (`btn-main` against `btn-ghost`) and a class added while an
  element is being built, neither of which is state. So it flags a bare word only when the app
  already styles that same word as `.is-<word>` or `.has-<word>` somewhere, or the word is in the
  rulebook's own state vocabulary. A brand new state word, used bare and never written with a
  prefix anywhere, gets past it.

A deliberate exemption is a comment naming the rule - `TYP-1 EXEMPTION` - above the block it
covers. `primitives.css`'s markdown heading stack is the one in the tree.

---

## Where things live

Three facts about this codebase shape every rule below.

| File | Reaches | Colour literals |
|---|---|---|
| `src/style.css` | host pages, and plugins as `__lowarc.css` | allowed |
| `src/theme.js` | host pages | allowed |
| `src/primitives-shared.css` | host pages **and every plugin iframe** | allowed |
| `src/primitives.css` | host pages only | no |
| `plugins/*/index.html` | that plugin only | no |

The shared files reach plugins because `src-tauri/src/plugin_assets.rs` `include_str!`s them and
serves them at virtual paths (`SHARED_STYLE_CSS`, `SHARED_PRIMITIVES_CSS`, and the same pattern for
`dropdown-shared.js` and `format-shared.js`). Shared JS follows that pattern; there is no other way
to get code into a plugin.

A plugin iframe is sandboxed with `allow-scripts` and no `allow-same-origin`, so it reports an opaque
origin. Its CSP is `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self' data:; media-src 'self' data:; worker-src 'self' blob:;
connect-src 'none'`.

**Build consequence.** `tauri.conf.json` sets `frontendDist: "../src"`, so `src/` is compiled into
the binary and a change there needs `cargo build` before you can see it. `plugins/` is read from disk
at runtime and needs no rebuild. This is the most common cause of "my CSS change did nothing."

---

## GRD - Ground rules

**GRD-1.** One way per job. If this file names a component for what you are building, use it. If it
does not, the job is new, and adding it here comes before writing it.

**GRD-2.** Shared before local. Before writing any CSS, check `primitives-shared.css`, then
`primitives.css`.

**GRD-3.** Extend by scoping, not by copying. To change a shared component in one place, write a
scoped descendant rule and a comment saying why. `src/editor.html:358` is the model: it overrides
`.sidebar-tab` for the icon-only rail and the comment explains that a rail icon has nothing else in
the row to anchor to. Never redefine the base class.

**GRD-4.** A new shared component needs a second caller. One surface wanting something is a scoped
override. Two surfaces wanting it is a component.

**GRD-5.** Retire as you add. A new variant of an existing kind means an old one goes. Say which in
the PR.

**GRD-6.** No emoji, in the UI, in code, or in comments. Icons are SVG.

**GRD-7.** Nothing is reachable by hover alone. A control that appears on hover is also reachable by
keyboard and visible when its row is selected. The keyboard path does not have to be focus on the
control itself, and often should not be: a control that is invisible until hover *and* in the tab
order is the worst of the three states, because a keyboard user lands on something they cannot see.
The file tab's close button is the model - `tabindex="-1"` so Tab skips it, with Delete or Backspace
on the focused tab as the keyboard equivalent (`base-slots.js`). Routing the key to the container
satisfies this rule; making the invisible control focusable does not.

---

## COL - Colour

**COL-1. [auto]** Colour comes from `var(--token)`. No hex, `rgb()`, `rgba()`, `hsl()` or named
colour outside the three files permitted above.

**COL-2.** A literal is allowed as a *fallback behind a token*, never alone. Monaco's theming API
takes hex rather than CSS variables, so `token("--bg", "#1e1e1e")` is correct and a bare `#1e1e1e`
is not.

**COL-3.** A colour that has no token gets one. Do not reach for `rgba()` because the shadow you want
is not in the palette.

**COL-4.** Status colour means status. `--danger`, `--yellow` and `--confirm` carry meaning. A
progress indicator travelling red to green is reporting "how far along", not "what state", and is the
one exception.

---

## TYP - Type

**TYP-1. [auto]** Four sizes, and no others.

| Size | Use |
|---|---|
| `11px` | Dense labels, row metadata, small controls |
| `12px` | Default UI text |
| `14px` | Emphasis, section headings, primary controls |
| `20px` | Display: page titles and the welcome screen only |

A popup's body text (`.popup-body`) is **14px**, on the emphasis row rather than the default one,
and that is settled rather than overlooked. A confirm body is the consequence line for an action
that cannot be undone - "This removes Physics from the project. This can't be undone." - and it is
the one sentence in the app most worth reading. The same class also wraps the keyboard-shortcuts
reference, which does not need emphasis; one size has to serve both, and the destructive case wins.

**TYP-1a.** One exemption: text rendered from somebody else's markdown. A plugin's or module's
README, CHANGELOG or LICENSE, shown through `renderMarkdown()` in the detail pane, keeps its own
heading stack (`18 / 16 / 14`). With body text at 12px the four sizes leave only 14 and 20 for
three heading levels, so every on-scale answer collapses two of them and a document with two
heading depths stops showing the difference. The exemption covers the heading hierarchy only:
body, lists and code in that block follow TYP-1 like everything else.

**TYP-2.** Weight carries emphasis before size does. Reach for a heavier weight at the same size
before stepping up.

**TYP-3.** One family, set once in `style.css`. Code surfaces use the mono family. Nothing else
declares a `font-family`.

---

## SHP - Shape and spacing

**SHP-1. [auto]** Two radii: `4px` for most things, `8px` for large surfaces (popups, panels,
`btn-lg`).

**SHP-2. [auto]** `50%` is allowed for a circle, and only where the element is square.

**SHP-3. [auto]** **No pills.** `999px`, `9999px`, or any radius large enough to fully round a side
is banned. A fully rounded element reads as decoration from somewhere else, and this is an IDE.

**SHP-3a. Open: SHP-1 and SHP-3 contradict each other below 8px.** SHP-3 bans any radius that fully
rounds a side; SHP-1 allows only `4px` and `8px`. On anything `8px` tall or thinner, `4px` is at
least half the short side, so it fully rounds it - the one value SHP-1 permits is a value SHP-3
bans, and nothing satisfies both. `.progress` is the case in the tree: an 8px track at `4px`, which
renders as a pill. It is written that way deliberately, because `4px` is the allowed value and the
look is unchanged from the `999px` it replaced.

**This is unresolved, not an exemption.** The fix is one of: SHP-3 measures intent (a radius *chosen*
to round a side fully, so `999px` stays banned and `4px` does not), or it carves out elements under
some thickness, or SHP-1 gains a smaller value for thin elements. The checker cannot decide this -
it reads the stylesheet, where `4px` is legal. Recorded here rather than only in the conversion
guide, which gets deleted.

**SHP-4.** A one-sided radius (`0 4px 4px 0`) is allowed where an element meets an edge. Use `4px` or
`8px` for the rounded corners.

**SHP-5.** Spacing is a multiple of `2px`, in practice `2`, `4`, `6`, `8`, `10`, `14`. Do not invent
`5px`.

---

## BUT - Buttons

**BUT-1.** Every button is `<button type="button">` with `class="btn"` plus one tier, or an intent
standing in for one (BUT-2). An `<a>` is never styled as a button. A `<div>` is never clickable.

**BUT-2.** Tier and intent are separate classes. They compose for `btn-ghost` only; see below.

Tiers, exactly one per button:

| Tier | Use |
|---|---|
| `btn-main` | The one primary action on a surface. Cyan fill. |
| `btn-sub` | A second action of equal weight. Cyan-dark fill. |
| `btn-outline` | Secondary actions. |
| `btn-ghost` | Toolbar and row affordances, and anything in a dense strip. |

Intents, at most one: `btn-danger`, `btn-confirm`, `btn-warning`, `btn-info`.

Write `class="btn btn-ghost btn-danger"`. Never a compound name like `btn-ghost-danger`.

**An intent standing alone is the filled tier**, and `btn-ghost` is the only tier that composes
with one. Measured: `btn-outline btn-danger` and `btn-main btn-danger` both render exactly as
`btn-danger` does - filled red - because the tiers are defined above the intents at equal
specificity, so the intent wins on source order. `.btn-ghost.btn-danger` beats it only by being two
classes. So a non-ghost tier next to an intent is dead markup: it reads like a decision and changes
nothing. Write the intent on its own when you want the filled button, and `btn-ghost` plus the
intent when you want the quiet one.

**BUT-3.** One `btn-main` per surface. If two actions both feel primary, one is `btn-sub` or
`btn-outline`.

**BUT-4.** `btn-icon-only` is a shape modifier and composes with any tier and intent. An icon-only
button carries an `aria-label` and a tooltip.

**BUT-5. [auto]** Three sizes.

| Size | Padding | Type | Radius |
|---|---|---|---|
| `btn-sm` | 4px 10px | 11px | 4px |
| `btn-md` | 8px 14px | 12px | 4px |
| `btn-lg` | 10px 18px | 14px | 8px |

**BUT-6.** A destructive action is `btn-danger` and names what it destroys. "Delete" is not a label.
"Delete Module" is.

---

## ROW - Rows and lists

Nearly every surface in this app is a list. This is the section that matters most.

**ROW-1.** One shared row component, in `primitives-shared.css` so plugins get it. Every list uses
it: the file tree, the plugin manager, breakpoints, terminal sessions, recents, the outline, and the
node-graph socket and file lists.

Two names this rule used to carry were wrong rather than unconverted. **Settings is not a list**: a
settings surface is a form, and `.setting-row` is its layout - a 220px control column beside a
description, 14px padding, a rule between entries. It is a different component on purpose and is not
becoming a row. **There is no media list**: the media viewer shows one item at a time in a stack of
full-pane surfaces (`.media-item`, `position: absolute; inset: 0`), and its only other markup is a
toolbar. Checking the rule's own list is what found both.

**ROW-2.** A row is one element with a label, optional metadata, optional trailing controls. Nesting
a row inside a row expresses tree indentation. It does not express a two-line row.

**ROW-3.** Row height is uniform within a list. A row that grows when selected makes a list jump.

**ROW-4.** Labels truncate with an ellipsis and carry a tooltip with the full text. Panels resize down
to a narrow floor (PAN-3), so assume the label does not fit.

**ROW-5.** Trailing controls are `btn btn-ghost btn-icon-only btn-sm`, visible when the row is
selected or focused, never on hover alone (GRD-7). Whatever sits in the trailing slot fits inside
the row without making it taller: a control that is taller than the row silently gives that one
list a different height from every other, which is the drift ROW-1 exists to remove. This has
caught three controls so far -- a two-option dropdown and the shared `.input` at 37px, and
`btn-icon-only btn-sm` at 28px against a 26px row -- so the sized-to-the-row versions are what the
slot takes: `.checkbox-box` for a boolean, `.list-row-edit` for a text field, and a 24px icon
button.

**ROW-6.** Selection is `is-selected` (STA-1), never a background colour written into the row's own
rule.

**ROW-7.** An empty list shows the empty state (EMP-1), never a zero-height container.

**ROW-8.** Reserved for tables. A real table is allowed, and the CSS for one does not exist yet.
Writing it means writing this rule first: the column, header, alignment and truncation rules go here
before any `<table>` goes in the app. Until then, tabular data is a list of rows.

---

## FLD - Fields and inputs

**FLD-1.** A labelled control is `field` + `field-label` + the control + optional `field-hint`, from
`primitives-shared.css`.

**FLD-2.** One `numeric-input`, from `primitives-shared.css`.

**FLD-3.** A native `<select>` is not used. The `dropdown` + `dropdown-option` component is the
single-select control, because a native select cannot be themed consistently across platforms.

**FLD-4.** A checkbox is `checkbox-row` + `checkbox-box`. Clicking the label toggles it.

**FLD-5.** Validation state is shown on the field, with text saying what is wrong. Never colour
alone.

---

## POP - Popups

**POP-1.** One popup system. `showPopup()` from a host page, `window.lowarc.openPopup()` from a
plugin. Never build an overlay, a backdrop or a modal by hand.

**POP-2.** A popup has a header with a title and a close button, a body, and an actions row at the
bottom with the primary action rightmost.

**POP-3.** Escape closes it. Clicking the backdrop closes it (KEY-2).

**POP-4.** **A confirmation is a popup.** Anything that asks the user to approve or cancel an action
goes here, including destructive confirmations and anything a plugin needs to ask. There is no
in-panel confirm and no inline confirmation bar.

**POP-4a. Open: a confirmation title's shape is unsettled.** POP-4 says a confirmation is a popup
and says nothing about what its title reads like. In the tree, `Delete File?` and `Revert Draft?`
**ask**, while `Unsaved Changes` **names**. Both are defensible - a question invites the answer the
buttons give, a noun phrase states the situation - but they should not both be shipping. Unresolved.

Out of scope for whatever is decided: the three native file-picker titles that read as imperative
prompts (`Choose a folder to export into`) beside two that are labels (`Open File`, `Open Folder`).
Those dialogs are drawn by Windows, not by Studio, and WRD-1 governs our own text.

**POP-5. [auto]** `alert()`, `confirm()` and `prompt()` are never called. A sandboxed plugin iframe
does not have them anyway.

---

## MEN - Menus

**MEN-1.** Three menu systems, doing three different jobs.

| System | Job |
|---|---|
| `menu-bar` + `menu-bar-item` | The window's File / Edit / View / Run / Help bar. |
| `#floating-menu-list` + `menu-dropdown-item` | Context, overflow and command menus. One element in the document, positioned by `src/editor/menus.js`; plugins reach it through `window.lowarc.showMenu()`. |
| `dropdown` + `dropdown-option` | The single-select control (FLD-3). |

**MEN-2.** A command menu fires an action. A dropdown shows a current value and changes it. Neither
does the other's job.

**MEN-3.** There is one floating menu element, reused. Do not create per-menu DOM.

**MEN-4.** Menu items are a label, an optional check mark, and an optional shortcut. No icons, no
descriptions, no two-line items.

**MEN-5.** A destructive menu item is last in its group, after a divider.

---

## TOA - Toasts

**TOA-1.** Everything the app needs to tell the user is a toast. Something happened, something
failed, something finished: toast. There are no banners, no notice strips, and no inline status text
in a panel.

**TOA-2.** There is one toast system with two doors, because a plugin cannot call a function in the
host page:

- Host pages call `showToast()` (`src/primitives.js`).
- Plugins call `window.lowarc.notify(variant, message)`, which posts to the host, which calls
  `showToast()`.

One implementation, one notification list. Never build a second path.

**TOA-3.** Every toast is also a notification, by design: `showToast()` pushes to the notification
list unconditionally, so something that happened while the user was looking elsewhere is still
findable. Do not bypass it.

**TOA-4.** `showToast()` returns a `dismiss()` handle. A toast reporting an operation in flight uses
it to close itself when the operation finishes.

**TOA-5.** **An error is a toast, and it says what happened and what to do.** "Could not read
module.json: line 4, column 12" beats "Invalid manifest". Specifically: an error never appears as red
text inside a panel, next to a field, or in a row. It goes to a toast, where it can be read and
dismissed, and where it does not reflow the thing the user was looking at.

**TOA-6.** Severity is a class on the component, never a colour written inline.

---

## TAB - Tabs

**TAB-1.** Three tab controls, genuinely different.

| Control | Job |
|---|---|
| `tab` | Section tabs: console sections, detail panes, manager pages. One padding, `8px 2px`. No dense variant. |
| `tab-bar` | Editor file tabs. Closeable, dirty mark, draggable. |
| `sidebar-tab` | Rail and manager navigation. |

**TAB-2.** The current tab is `is-active` (STA-2).

**TAB-3.** `tab-panel` is show/hide plumbing, not a tab. It carries no visual treatment.

---

## PAN - Panels and toolbars

**PAN-1.** One `.toolbar`, in `primitives-shared.css`:
`display:flex; align-items:center; gap:6px; padding:6px 10px; border-bottom:1px solid var(--border); flex:none`.
Every panel needing a control strip across its top uses it.

**PAN-2.** An inline icon group inside a header row is not a toolbar and does not use that name.

**PAN-3.** Panels are resizable, and their floor is **a user setting**, defaulting to 160px. The user
can lower it, so there is no width you may assume. Design for the panel being narrower than anything
you would choose, and never read the default as a target. Nothing inside a panel has a hard-coded
width at or above 100px without a comment saying why it cannot shrink.

**PAN-4.** One divider system: `divider`, `divider-col`, `divider-row`. To reuse a divider's hit
region without its positioning, add a second class rather than duplicating the rule;
`src/editor.html:501` is the model.

**PAN-5.** A panel's own chrome is 11px or 12px type (TYP-1). A panel is not a page and does not get
display type.

---

## EMP - Empty and loading states

**EMP-1.** A collection with nothing in it says exactly **"Nothing to display"**. No per-surface
wording, no variations.

**EMP-1a.** A collection emptied by a *filter* is not an empty collection, and says what was
filtered: `No plugins match "foo".` The items exist; the user's own query is why none are showing,
and that is the one thing they need told. EMP-1's fixed wording would remove it. This covers a
search box or a filter field only - not a list that happens to have nothing in it.

**EMP-2.** A surface that is empty because the user has not opened anything yet is a *different*
state and keeps its call to action. "No file open" is correct, because the panel knows the next step
and the user may not. Use this only where there is a genuine next step.

**EMP-3.** A failure is neither of the above. It is a toast (TOA-5).

**EMP-4.** A spinner is for an indeterminate wait and appears immediately. No delay threshold: a
spinner that sometimes flashes is better than a UI that sometimes looks frozen. Its animation stops
when it is not visible.

`.spinner` in `primitives-shared.css`: a 16px square, `--border` track with a `--cyan` arc. A caller
puts one in the DOM when a wait starts and replaces it with the result - there is no visibility
class to manage and nothing to schedule. Give it `role="status"` and an `aria-label`, because it
stands in for text a screen reader could otherwise read. "Stops when not visible" needs no code:
`display: none` terminates an animation on an element and its descendants, which is how every
surface in this app hides one. Reduced-motion gets the ring without the spin.

**EMP-5.** A skeleton is for content whose row shape is known before the data arrives: a file tree, a
plugin list, a marketplace page. It matches the real row height so nothing jumps when data lands.

**Not built, and deliberately so.** Nothing in the app waits on content whose shape it already
knows: the file tree, plugin list and module list are all rendered from data that is already in
hand, and the marketplace - the one surface this rule was written for - does not exist yet
(`modules.html` and `plugins.html` both say so in as many words). GRD-4 wants a second caller before
a shared component exists, and there is not yet a first. Build it with the marketplace, matching
`.list-row`'s 26px so nothing jumps. Until then this rule describes the right answer to a question
nobody has asked.

**EMP-6.** `.progress` covers the determinate case, where the fraction is known. Use it rather than a
spinner whenever you can count.

---

## ICO - Icons

**ICO-1.** Icons are SVG with `currentColor`. Never a font glyph, never an emoji, never an image file
for a UI icon.

**ICO-1a.** One carve-out: a **vendored icon set** that upstream ships as a font. Today that is the
file-type icons in `src/vendor/seti-icons/` (vscode's Seti theme: `font-family: "lowarc-seti"`,
`content: "\E001"`, `seti.woff`), covering 178 file types from a generated stylesheet. ICO-1 exists
so Studio's own iconography is one system that inherits colour and scales with its box; it was never
meant to forbid re-vendoring somebody else's set, and redrawing 178 glyphs as SVG would buy nothing
a user can see while throwing away every future upstream update.

The carve-out is narrow on purpose. It covers a set that is **vendored and generated**, never a font
glyph written by hand, and never Studio's own interface iconography, which is ICO-2's sheet without
exception. A second vendored set would have to earn this the same way.

**ICO-2.** **Every icon comes from the icon sheet**, `src/ui-icons-shared.js`, which holds the path data
for all of them in one place. It reaches plugins the same way `dropdown-shared.js` and
`format-shared.js` do: `include_str!`'d by `src-tauri/src/plugin_assets.rs` and served at a virtual
path. An SVG sprite file is not an option, because `<use href="icons.svg#name">` is blocked by the
plugin CSP's `default-src 'none'`.

**ICO-3.** A new icon goes in the sheet first, named, and is used from there. Never paste path data
into a panel.

**ICO-4.** One copy of a glyph's path data, which lives in the sheet. Several *classes* may draw
the same glyph when they are different positions rather than different copies: today
`.list-row-marker.is-chevron` (a row's expand marker), `.dropdown-chevron` (a trigger's affordance)
and `.dropdown-menu-group-chevron` (a 16px square toggle on a menu divider) are three positions,
and folding them would give a dropdown trigger a 16px box and a border-radius it has no use for.

This rule used to read "one `.chevron`, one `.file-icon`, both in `primitives-shared.css`", and
converting it showed that asked for the wrong thing twice. The chevron was six hand-drawn copies of
one glyph, five of which had drifted to stroke 1.7 against the sheet's 1.4 - the duplication was in
the path data, not the class names. And there is only one `.file-icon`, in a **generated** vendor
file, so the rule as written demanded a move that re-vendoring would undo.

The file icon was an open conflict with ICO-1 for several passes, because it is a webfont glyph and
ICO-1 said never a font glyph with no vendor exception. **Settled: ICO-1a** is that exception. The
`.file-icon` stays where it is, in the generated vendor stylesheet, and this rule does not ask for
it to move -- a rule that demands a change re-vendoring would undo is a rule that loses.
Converting the rest of it took the app from 93 inline `<svg>` bodies to 7, of which 3 are vendored
Monaco. What is left is four glyphs the sheet does not have: a second plug (plugin-hosting.js), a
rounded square and a comment false-positive (primitives.js), and a music note drawn on a 24-unit
grid (media-viewer.js). An unknown name is now a CI failure rather than a silent gap:
`scripts/check-ui-icons.cjs` checks `data-icon="name"` as well as `lowarcIcon("name")`, because
hydration leaves an unknown name as an empty `<svg>` that renders as a correctly-sized hole and
reads as a CSS bug rather than a typo.

One thing the sweep surfaced is a decision, not a conversion: the sheet holds two glyphs that both
mean settings - `settings` (a gear, used by the editor toolbar) and `list` (sliders, used by the
welcome screen and the gallery, all four of those labelled Settings). That is not ICO-4 duplication,
since the path data differs, but shipping both means the same intent has two pictures, and `list` is
a name that describes the lines while ignoring the knobs.

**ICO-5.** 16px viewBox, sized by CSS.

**ICO-6.** An icon-only control has an `aria-label` and a tooltip (BUT-4).

---

## STA - State marks

**STA-1.** `is-selected` means the user picked this.

**STA-2.** `is-active` means this is the current or focused one.

The distinction is real: a file tree row stays `is-selected` while focus moves to the editor, and the
editor's tab is `is-active`. A row can be both.

**STA-2a.** A toggle button is `is-active` while the thing it controls is open or on, and carries
`aria-pressed` to match. Those two are one state and are written together, never by two separate
lines that can drift. `is-open` (STA-3) belongs to the panel, not to the button that opens it.

**STA-3.** `is-open` means a panel or disclosure is open.

**STA-4. [auto]** Every state class carries the `is-` or `has-` prefix. A bare `selected` is wrong.

**STA-5.** State is a class, never an inline style and never the `hidden` attribute. Visibility is
`is-visible` against a base rule of `display: none`.

**STA-6.** **A status indicator is a dot or a word, never both.** A coloured dot next to a word that
says the same thing is the same information twice. Use a dot where there is no room for a word, such
as a tree row at 160px. Use a word where there is room. Do not pair them.

---

## KEY - Keyboard

**KEY-1.** Every action reachable by mouse is reachable by keyboard.

**KEY-2.** Escape dismisses the topmost dismissable surface, in this order: floating menu, then
popup, then a panel's own transient state. A surface that can be opened handles Escape.

**KEY-2a.** A control that opens - a dropdown, a searchbar - sits above all three, because it opens
*inside* one of them. Escape closes the control and leaves the surface holding it alone.

**KEY-2b.** One document, one Escape handler. The order above is a decision about which single
surface closes, so it cannot be spread across the surfaces themselves: each one would only know
that it is open, never that something nearer the user is open too.

**KEY-3.** Tab order follows reading order. No positive `tabindex`.

**KEY-3a. Open: nothing says where focus lands when a surface opens.** `showPopup()` focuses
`focusableIn(box)[0]`, and a popup's header close button comes first in DOM order, so opening "New
project name" puts focus on the X: you must Tab or click before typing. Every popup in the app
behaves this way. The fix is one line in the base (prefer a field over `.popup-close`), but it
changes behaviour for all of them at once and no rule covers initial focus, so it is a decision
rather than a bug. Unresolved.

**KEY-4.** Focus is always visible. Never remove an outline without replacing it.

**KEY-4a.** `all: unset` removes the focus ring too, and says nothing about having done it. Reading
the rule above as "look for `outline: none`" finds one site in this codebase and misses ten: every
`all: unset` control had been Tab-reachable with no visible focus whatsoever since it was written -
the window buttons, both tab strips, the toast and popup close buttons, the menu items, the
searchbar's clear button and the numeric steppers. A hidden control counts as well: a checkbox is
`opacity: 0` at 0x0 so `.checkbox-box` can stand in for it, which means the ring was being painted
on something invisible. Ring whatever the user actually sees.

The replacement must also out-specify the rule that removed it. `all: unset` on a class is one
class deep, so a bare `:focus-visible { ... }` default ties with it and loses on file order --
primitives.css loads after primitives-shared.css. Putting `:focus-visible` on the selector itself
wins whatever the order is.

Offset outward by 2px, except where that would be clipped: inward by 2px when the control sits
against a clipping edge. Three do - a dropdown option inside the menu's own padding, a stepper 1px
inside `.numeric-input`, and a window button flush with the top of the window.

**KEY-5.** A command belongs in the command palette as well as its menu or button.

---

## WRD - Words

**WRD-1. Labels are Title Case. Sentences are sentence case.**

The line is label versus statement. A label names a thing or an action; a statement says something
about the world.

**Title Case** - buttons, menu items, tab labels, panel titles, popup titles, field labels, settings
names, column headers:

> Delete Module, Open Folder, Save All, Run Configuration, New File

Capitalise every word except articles (*a*, *an*, *the*), coordinating conjunctions (*and*, *but*,
*or*, *nor*), and short prepositions (*as*, *in*, *on*, *at*, *to*, *of*, *for*, *by*, *with*) - unless the
word is first or last.

> Save As, Save as Preset, Open in New Tab, Export to Folder, Check for Updates

**Sentence case** - toasts, errors, hints, empty states, descriptions, and anything that
reads as a sentence:

> Nothing to display, No file open, Could not read module.json: line 4, column 12

**WRD-1a.** A tooltip takes the case of the job it is doing, which is why it is not in either list
above. On an icon-only control the tooltip *is* that control's name, so it is a label: "New
Terminal", "Toggle Console". A tooltip that explains or states something is a sentence, the same as
a hint. ICO-6 requires an icon-only control to carry both a tooltip and an `aria-label`, and those
two must not disagree: same words, same case. The `aria-label` may be the more specific of the two,
naming what the control acts on, because it is read without the surrounding context a tooltip is
seen in - a tooltip reading "Close" beside an `aria-label` reading "Close Panel" is right, and the
visible wording is still contained in the spoken one. What is not allowed is the same words in two
cases. Before this rule existed `#console-expand` carried `data-tooltip="Maximize Console"` and
`aria-label="Maximize console"` on the same element, and the three menu-bar toggles read sentence
case while the menu items doing the identical thing read Title Case.

**WRD-2.** A button label is a verb phrase naming what happens: "Save", "Delete Module", "Open
Folder". Never "OK", never "Submit".

**WRD-3.** Ordinary punctuation. No em dashes in UI strings; use a comma, a colon or a full stop.

**WRD-3a.** The one exception is the ellipsis, and it is `…` rather than three full stops.
A label ends in one when the command needs something more from you before it does anything:
"New Project…" wants a name, "Export…" wants a folder, "Browse…" wants a file,
"Modules…" is where you go to install one. A command that is finished the moment it runs takes
no ellipsis, even when it opens a window: "About LowArc Studio" and "Keyboard Shortcuts" open a
popup and only show you something, so they end there, the same as "Save" or "Run". The test is
whether the command is waiting on you, not whether a window appeared. A placeholder awaiting input
("Search settings…") and an operation still going ("Loading…") are the other two uses, and
both are ordinary.

**WRD-4.** No exclamation marks.

**WRD-5.** Name the thing the user named it. If they called the folder `src`, the message says `src`.

---

## PLG - The plugin boundary

**PLG-1.** Every plugin receives `primitives-shared.css` and the shared JS. Before adding any CSS to
a plugin, check what you already have: `btn`, `field`, `input`, `checkbox-row`, `dropdown`,
`numeric-input`, `tooltip-popup`, `toolbar`, `chevron`, `file-icon`, the row component, the empty
states, `progress`, spinner, skeleton, and the icon sheet.

**PLG-2.** A plugin does not redefine a shared class.

**PLG-3.** A plugin that needs a shared component changed **edits `src/primitives-shared.css`**.
There is no runtime request mechanism and no per-plugin fork. Because the file is `include_str!`'d
into the binary, the change reaches every plugin on the next `cargo build`. A change that only suits
one plugin is a scoped override in that plugin instead (GRD-3).

**PLG-4.** A plugin reaches host behaviour only through `window.lowarc`: `broadcastToSelf`, `call`,
`createFile`, `editFile`, `getSettings`, `initNumericInputs`, `initTooltips`, `markDirty`,
`markErrors`, `notify`, `notifyPathDeleted`, `notifyPathRenamed`, `on`, `openFile`, `openInspector`,
`openPopup`, `pickOpenFile`, `refreshFile`, `requestClose`, `saveFile`, `setCommands`,
`setDiffStatus`, `showMenu`, and `readFile`.

**PLG-4a.** A plugin's filesystem access is scoped to the files it was given, plus everything inside
those files' own folders, at any depth. It never reaches above a granted folder. The check is
host-side, in `isReadableByIframe` beside `windowToFilePaths` (`src/editor/tabs-inspector.js`,
enforced in `src/editor/split-view.js`), because only the host knows which iframe asked and what it
opened. `validate_file_path` in `src-tauri/src/lib.rs` is a sanity backstop and says so in its own
comment; it is not the boundary. Never widen the boundary in Rust; widen it in the host, where the
asking iframe is known.

The depth is deliberate, and it is the second version of this rule. "Files beside them in the same
directory" was the first, and it refused `textures/wood.png` next to a `.gltf` - which is not an
edge case but the layout every glTF exporter writes by default, so loose models stayed broken for
the reason the rule existed to fix.

What the widening costs: a granted folder's whole subtree, so a file opened at the root of a drive
grants that drive. That follows from the rule rather than from any one implementation of it, and
special-casing it in code would make the boundary mean two things depending on where a file sits.

Two things are not negotiable in the check. A path containing `..` is refused rather than resolved,
because resolving it means reimplementing path semantics where being subtly wrong is a capability
leak. And containment is tested against the folder *plus its separator*: a bare prefix test reads a
granted `…/models` as permission over `…/models-private`, a different folder that merely starts
with the same letters. `scripts/check-plugin-scope.cjs` pins both, against the shipped function
rather than a copy.

**PLG-5.** A plugin panel cannot reach the network: its CSP sets `connect-src 'none'`, and it cannot
run an inline `<script>` or `@import` a stylesheet. **A plugin that needs the network puts it in a
backend process**, reached with `window.lowarc.call()`. This is how `file_explorer_backend.exe` and
`terminal_backend.exe` already work. The sandbox stops a *panel* from reaching out on its own; it
does not stop the plugin from having a network layer.

**PLG-6.** A plugin's panel is a panel and will be dragged down to the panel floor (PAN-3). Build for
it being narrow, not for the width it opens at.

**PLG-7.** A plugin wrapping a third-party widget (Monaco, xterm) owns only its own chrome, and that
chrome follows this rulebook. The widget's interior does not, and the boundary is stated in the
plugin's README.

---

## Build with

If you are building something in the left column, use the right column.

| Building | Use | Lives in |
|---|---|---|
| Any button | `btn` + tier (+ intent) + size | `primitives-shared.css` |
| Icon button | `btn btn-ghost btn-icon-only btn-sm` | " |
| A list or tree | the row component | " |
| A labelled control | `field` + `field-label` + `field-hint` | " |
| Single select | `dropdown` + `dropdown-option` | " |
| Checkbox | `checkbox-row` + `checkbox-box` | " |
| Number entry | `numeric-input` | " |
| Panel control strip | `toolbar` | " |
| Any icon | the icon sheet | `src/ui-icons-shared.js` |
| Chevron, file icon | `chevron`, `file-icon` | `primitives-shared.css` |
| Tooltip | `tooltip-popup` + `initTooltips()` | " |
| Determinate progress | `progress` | " |
| Indeterminate wait | spinner | " |
| Known-shape wait | skeleton | " |
| Nothing in a collection | empty state, "Nothing to display" | " |
| Nothing opened yet | not-started state | " |
| A modal task, or any confirmation | `showPopup()` / `lowarc.openPopup()` | `primitives.css` |
| Context or command menu | `lowarc.showMenu()` / `menus.js` | `primitives.css` |
| Telling the user anything at all | `showToast()` / `lowarc.notify()` | `primitives.css` |
| Section tabs | `tab` | `primitives.css` |
| File tabs | `tab-bar` | `editor.html` |
| Rail / manager nav | `sidebar-tab` | `primitives.css` |
| Split handle | `divider` + `divider-col` / `divider-row` | `editor.html` |
| Filter box | `searchbar` | `primitives.css` |

Not in this app: banners, inline confirm bars, drawers, breadcrumbs, thumbnails, pills, accordions,
carousels, avatars, steppers. Tables are allowed but unbuilt (ROW-8). Adding any of these means
writing its rule here first.

---

## Before you open a PR

- [ ] No new CSS that the shared files already provide (GRD-2, PLG-1)
- [ ] No shared class redefined; overrides are scoped and commented (GRD-3, PLG-2)
- [ ] Colour is `var(--token)`, or a literal behind a token fallback (COL-1, COL-2)
- [ ] Type is 11, 12, 14 or 20px (TYP-1)
- [ ] Radius is 4px, 8px or 50% on a square. No pills (SHP-1, SHP-3)
- [ ] Buttons: one tier, at most one intent, one of three sizes (BUT-2, BUT-5)
- [ ] One `btn-main` per surface (BUT-3)
- [ ] Icon-only buttons have `aria-label` and a tooltip that do not disagree (BUT-4, ICO-6, WRD-1a)
- [ ] Every icon came from the icon sheet (ICO-2, ICO-3)
- [ ] Lists use the row component; labels truncate with a tooltip (ROW-1, ROW-4)
- [ ] A new trailing-slot control is measured against the row, not assumed to fit (ROW-5)
- [ ] Empty collections say "Nothing to display" (EMP-1)
- [ ] Errors go to a toast, not inline red text (TOA-5)
- [ ] Confirmations are popups (POP-4)
- [ ] No `alert`, `confirm` or `prompt` (POP-5)
- [ ] Status is a dot or a word, not both (STA-6)
- [ ] State is `is-`/`has-` classes, not inline styles or `hidden` (STA-4, STA-5)
- [ ] A toggle button's `is-active` and its `aria-pressed` are written together (STA-2a)
- [ ] Escape is handled in the document's one handler, not in the new surface (KEY-2b)
- [ ] Escape dismisses anything you made dismissable (KEY-2)
- [ ] Nothing reachable by hover alone (GRD-7)
- [ ] A control styled with `all: unset` has a focus ring put back (KEY-4a)
- [ ] Labels are Title Case, sentences are sentence case (WRD-1)
- [ ] Verb-phrase buttons, no em dashes, no exclamation marks (WRD-2, WRD-3, WRD-4)
- [ ] Works at the panel floor width (PAN-3)
- [ ] If you added a variant, you retired one, and the PR says which (GRD-5)
- [ ] Changed something in `src/`? You ran `cargo build`, or you were looking at stale CSS

---

## Revisions

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-03 | Locked. 98 rules across 18 sections, built from an inventory of 41 UI files rather than adapted from anything. |
| 2.0 | 2026-12-07 | Converting the code to the rules found eleven places the rules were wrong. 110 rules, still 18 sections. **Major, because three rules changed meaning and code written against 1.0 may now be wrong:** BUT-1/BUT-2 (tier and intent compose for `btn-ghost` only - an intent standing alone *is* the filled tier, so `btn-outline btn-danger` was legal and is now dead markup CI rejects), and ROW-1 (settings is a form, not a list, and the media list it named does not exist). Added: ICO-1a, KEY-4a, WRD-1a, STA-2a, KEY-2a, KEY-2b, TYP-1a, EMP-1a, WRD-3a, and three open questions recorded rather than answered - SHP-3a, POP-4a, KEY-3a. Widened, not added: PLG-4a, which already existed and now covers a model's own folder and below. |
