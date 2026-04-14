# Link Formatter — Obsidian Plugin

Automatically formats bare URLs into markdown links on save, overrides link click behavior, and replaces Obsidian's default link expansion with a non-disruptive hover tooltip.

---

## Features

### 1. URL auto-format on save
When a `.md` file is saved, bare URLs are transformed into markdown links.

Processing order:
1. **Named patterns** — matched by URL prefix, formatted with a configured label
2. **Catch-all** — any remaining bare `http/https` URL becomes `[*link*](url)`

Already-formatted links (`[text](url)`) are never re-processed (negative lookbehind on `(`).

### 2. Link click override
- **Click** → copies URL to clipboard
- **Cmd/Ctrl + click** → opens in browser

Only affects external `http/https` links. Obsidian internal links are unaffected.

### 3. Link editor (CM6 ViewPlugin)
Replaces Obsidian's default behavior of expanding `[label](url)` to raw markdown when the cursor is near it.

- **Cursor outside link** — raw markdown is hidden; only the label is rendered as a styled widget. No expansion, no layout shift.
- **Cursor inside link** — raw markdown is shown (for editing) with a subtle background highlight to visually contain it.
- **Hover tooltip** — appears on mouseenter on the widget:
  - Full URL in monospace
  - **Copy** button — copies URL to clipboard
  - **Edit** button — opens a modal to change label and/or URL, then patches the document in place
  - Auto-flips above the element if near the bottom of the viewport

---

## Settings (`src/settings.ts`)

| Setting | Type | Default | Description |
|---|---|---|---|
| `overrideLinkClick` | bool | `true` | Click-to-copy / Cmd+click-to-open |
| `catchAllEnabled` | bool | `true` | Format unmatched URLs with fallback label |
| `catchAllLabel` | string | `*link*` | Label used for catch-all links |
| `patterns` | `LinkPattern[]` | see below | Named URL patterns |

### `LinkPattern`
| Field | Description |
|---|---|
| `urlPrefix` | URL prefix to match (e.g. `https://www.figma.com/design/`) |
| `label` | Display text. Empty = extract first path segment after prefix (e.g. Jira ticket ID) |
| `enabled` | Toggle without deleting |

### Default patterns
| Prefix | Label | Example output |
|---|---|---|
| `https://jira.smilegate.net/browse/` | *(empty → ticket ID)* | `[INDIA-28496](...)` |
| `https://www.figma.com/design/` | `Figma link` | `[Figma link](...)` |
| `https://sgp-internal.slack.com/archives/` | `Slack thread` | `[Slack thread](...)` |

---

## Files

```
src/
  main.ts         — plugin entry, registers vault listener, click handler, CM6 extension
  settings.ts     — BrimLinkPlugin interface, defaults, settings UI
  link-editor.ts  — CM6 ViewPlugin, LinkWidget, EditLinkModal, hover tooltip
styles.css        — widget + tooltip styles
manifest.json     — plugin metadata (id: jira-link-formatter)
```

---

## Dev

```bash
npm run dev     # watch mode
npm run build   # production build
```

Reload plugin in Obsidian: Settings → Community Plugins → disable/enable.
