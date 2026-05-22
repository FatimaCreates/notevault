# ANSWERS.md

## 1. How to run

**Prerequisites:** Node.js 18 or higher. Download from https://nodejs.org if needed.

```bash
cd notevault
npm install
npm start
```

Open **http://localhost:3000** in any browser.

That's it — no database installation, no environment variables, no Docker.  
Notes persist in `db/notevault.db`, which is created automatically on first run.

To use a different port: `PORT=8080 npm start`

---

## 2. Stack choice

**Chosen stack:** Node.js + Express + sql.js (pure-JS SQLite) + Vanilla HTML/CSS/JS frontend.

**Why this stack:**

- **Node.js + Express** is the fastest path from "I want a REST API" to a running server with zero boilerplate. It's the right size for this scope — not so minimal that I'm reinventing routing, not so heavy that I'm fighting a framework.
- **sql.js** compiles SQLite to WebAssembly, so it runs without any native compilation step. The result is a real relational database with no installation — just `npm install`. The DB exports to a binary file on every write, so persistence is reliable and the file is portable.
- **Vanilla JS frontend** keeps the asset pipeline simple. No build step, no bundler config, no framework version mismatch. The reviewer can open DevTools and read the source directly.

**A worse choice would be:** MongoDB (or any hosted DB service). It requires a running daemon or an internet connection and an account, both of which are failure modes on "a fresh machine." The task explicitly says persistence between runs — a file-based DB is a much more reliable guarantee for a local demo.

Another bad choice: a Python CLI. It would work for CRUD, but the "one feature you'd actually want" (real-time search, color filtering, visual hierarchy from pin/color) is much harder to express well in a terminal than in a browser.

---

## 3. One real edge case

**Edge case: searching with SQL wildcard characters in the query string.**

**File:** `server.js`, the `GET /api/notes` handler (around line 50).

```js
const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
result = db.exec(
  `SELECT * FROM notes
   WHERE title LIKE ? ESCAPE '\\'  OR body LIKE ? ESCAPE '\\'`,
  [like, like]
);
```

**What it handles:** If a user types `50%` or `_draft` or a backslash into the search box, those characters have special meaning in SQL `LIKE` expressions. `%` matches any sequence of characters, `_` matches any single character, and `\` is the escape character itself.

**Without this handling:** Searching for `50%` would match every note (since `%50%%` degrades to `%` which matches everything). Searching for `_note` would match any note whose title has exactly one character before "note" — completely wrong results. Backslashes in the query could cause a SQL syntax error.

**The fix:** Escape those three characters with a backslash before interpolating into the pattern, then tell SQLite to treat `\` as the escape character via `ESCAPE '\\'`.

---

## 4. AI usage

**Tool used:** Claude (claude.ai)

1. **Initial architecture** — Asked: *"What's the simplest way to get real SQLite persistence in a Node.js app that a reviewer can run on a fresh machine without installing anything?"* It suggested `better-sqlite3` (native module, requires build tools) vs `sql.js` (pure Wasm). I chose `sql.js` based on that comparison. Claude's original suggestion leaned toward `better-sqlite3`; I changed it after confirming that `node-gyp` would fail in environments without Python/build-tools, which is a common "fresh machine" failure mode.

2. **SQL wildcard escaping** — Asked: *"How do I safely use user input in a SQLite LIKE query in sql.js?"* It provided the escape regex and the `ESCAPE` clause. I kept the logic but changed the regex from `[%_]` (which it originally suggested) to `[%_\\]` — it forgot to escape the backslash itself, which would have left a subtle bug when users searched for file paths.

3. **CSS variables for the color tag system** — Asked: *"How do I make a sidebar color-filter UI where clicking a swatch filters a list?"* It sketched the data-attribute pattern I used. I rewrote the visual design entirely (it defaulted to a generic light theme; I wanted a dark editorial aesthetic with the DM font family).

**Most significant change:** Item 2 above — adding `\\` to the escape regex. Claude's output would have correctly escaped `%` and `_` but silently passed raw backslashes through, breaking search for any user who typed a Windows file path like `C:\notes`.

---

## 5. Honest gap

**What isn't good enough:** The persistence mechanism writes the entire SQLite database to disk on every single save. `sql.js` doesn't support incremental WAL writes like native SQLite — it exports the full binary buffer each time. For a notes app with a few hundred KB of data this is fine, but it would become noticeably slow with large attachments or hundreds of notes.

**What I'd do with another day:** Replace `sql.js` with `better-sqlite3` (the native SQLite binding), set up a proper build step in the README (install Python + build-tools, or provide a pre-built binary for common platforms), and switch to native SQLite's WAL mode for fast incremental writes. Alternatively, use Bun as the runtime — it ships with a built-in SQLite module that requires zero compilation and supports proper file-backed writes, making this a non-issue.
