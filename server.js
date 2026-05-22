const express = require("express");
const path = require("path");
const fs = require("fs");
const initSqlJs = require("sql.js");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "db", "notevault.db");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let db;

// ─── DB Bootstrap ──────────────────────────────────────────────────────────

async function initDB() {
  const SQL = await initSqlJs();

  // Load existing DB file if present, otherwise start fresh
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS notes (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      title     TEXT    NOT NULL DEFAULT '',
      body      TEXT    NOT NULL DEFAULT '',
      color     TEXT    NOT NULL DEFAULT 'default',
      pinned    INTEGER NOT NULL DEFAULT 0,
      created_at TEXT   NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT   NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Persist to disk immediately after any write
  persistDB();
  console.log(`✅  Database ready at ${DB_PATH}`);
}

function persistDB() {
  const data = db.export();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function rowsToObjects(result) {
  if (!result || result.length === 0) return [];
  const { columns, values } = result[0];
  return values.map((row) =>
    Object.fromEntries(columns.map((col, i) => [col, row[i]]))
  );
}

// ─── Routes ────────────────────────────────────────────────────────────────

// GET /api/notes?q=search_term
app.get("/api/notes", (req, res) => {
  const q = (req.query.q || "").trim();
  let result;
  if (q) {
    // Full-text search across title + body (edge case: SQL LIKE with % wildcards)
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    result = db.exec(
      `SELECT * FROM notes
       WHERE title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\'
       ORDER BY pinned DESC, updated_at DESC`,
      [like, like]
    );
  } else {
    result = db.exec(
      "SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC"
    );
  }
  res.json(rowsToObjects(result));
});

// GET /api/notes/:id
app.get("/api/notes/:id", (req, res) => {
  const result = db.exec("SELECT * FROM notes WHERE id = ?", [req.params.id]);
  const rows = rowsToObjects(result);
  if (rows.length === 0) return res.status(404).json({ error: "Not found" });
  res.json(rows[0]);
});

// POST /api/notes
app.post("/api/notes", (req, res) => {
  const { title = "", body = "", color = "default", pinned = 0 } = req.body;

  // Edge case: reject notes where both title and body are blank
  if (!title.trim() && !body.trim()) {
    return res.status(400).json({ error: "Note must have a title or body." });
  }

  db.run(
    `INSERT INTO notes (title, body, color, pinned) VALUES (?, ?, ?, ?)`,
    [title.trim(), body.trim(), color, pinned ? 1 : 0]
  );
  persistDB();

  const last = db.exec("SELECT last_insert_rowid() AS id");
  const id = last[0].values[0][0];
  const result = db.exec("SELECT * FROM notes WHERE id = ?", [id]);
  res.status(201).json(rowsToObjects(result)[0]);
});

// PUT /api/notes/:id
app.put("/api/notes/:id", (req, res) => {
  const existing = rowsToObjects(
    db.exec("SELECT * FROM notes WHERE id = ?", [req.params.id])
  );
  if (existing.length === 0) return res.status(404).json({ error: "Not found" });

  const { title, body, color, pinned } = req.body;
  const note = existing[0];

  const newTitle  = title  !== undefined ? title.trim()  : note.title;
  const newBody   = body   !== undefined ? body.trim()   : note.body;
  const newColor  = color  !== undefined ? color         : note.color;
  const newPinned = pinned !== undefined ? (pinned ? 1 : 0) : note.pinned;

  // Edge case: reject blank-out updates
  if (!newTitle && !newBody) {
    return res.status(400).json({ error: "Note must have a title or body." });
  }

  db.run(
    `UPDATE notes SET title=?, body=?, color=?, pinned=?, updated_at=datetime('now') WHERE id=?`,
    [newTitle, newBody, newColor, newPinned, req.params.id]
  );
  persistDB();

  const updated = db.exec("SELECT * FROM notes WHERE id = ?", [req.params.id]);
  res.json(rowsToObjects(updated)[0]);
});

// DELETE /api/notes/:id
app.delete("/api/notes/:id", (req, res) => {
  const existing = rowsToObjects(
    db.exec("SELECT * FROM notes WHERE id = ?", [req.params.id])
  );
  if (existing.length === 0) return res.status(404).json({ error: "Not found" });
  db.run("DELETE FROM notes WHERE id = ?", [req.params.id]);
  persistDB();
  res.json({ deleted: true, id: Number(req.params.id) });
});

// PATCH /api/notes/:id/pin  — toggle pin
app.patch("/api/notes/:id/pin", (req, res) => {
  const existing = rowsToObjects(
    db.exec("SELECT * FROM notes WHERE id = ?", [req.params.id])
  );
  if (existing.length === 0) return res.status(404).json({ error: "Not found" });
  const newPinned = existing[0].pinned ? 0 : 1;
  db.run(
    "UPDATE notes SET pinned=?, updated_at=datetime('now') WHERE id=?",
    [newPinned, req.params.id]
  );
  persistDB();
  res.json({ id: Number(req.params.id), pinned: newPinned === 1 });
});

// ─── Start ──────────────────────────────────────────────────────────────────

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀  NoteVault running → http://localhost:${PORT}`);
  });
});
