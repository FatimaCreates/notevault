# NoteVault

A persistent notes app with full-text search, color tags, and pinning.  
Built with **Node.js + Express + SQLite (sql.js)** — no Docker, no database setup.

---

## Quick Start

```bash
# 1. Install Node.js 18+ if not already installed
#    https://nodejs.org/

# 2. Clone / unzip the project, then:
cd notevault

# 3. Install dependencies
npm install

# 4. Run
npm start
```

Then open **http://localhost:3000** in your browser.

Your notes are stored in `db/notevault.db` and persist across restarts.

---

## Features

| Feature | Description |
|---|---|
| Create / Edit / Delete | Full CRUD for notes |
| **Full-text search** | Live search across titles and bodies |
| **Color tags** | 5 colors + filter sidebar |
| **Pin notes** | Pinned notes always appear at the top |
| Autosave | Saves 1.5 s after you stop typing, or Ctrl+S |
| Persistence | SQLite file survives restarts |

---

## Project Structure

```
notevault/
├── server.js          # Express API + SQLite logic
├── public/
│   ├── index.html     # Single-page UI
│   ├── style.css      # Dark editorial theme
│   └── app.js         # Frontend JS
├── db/
│   └── notevault.db   # Created automatically on first run
├── README.md
└── ANSWERS.md
```

---

## API Reference

| Method | Path | Description |
|---|---|---|
| GET | `/api/notes` | List all notes (optional `?q=search`) |
| GET | `/api/notes/:id` | Get single note |
| POST | `/api/notes` | Create note |
| PUT | `/api/notes/:id` | Update note |
| DELETE | `/api/notes/:id` | Delete note |
| PATCH | `/api/notes/:id/pin` | Toggle pin |
