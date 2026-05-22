/* ── NoteVault App ─────────────────────────────────── */

const $ = id => document.getElementById(id);

// State
let notes        = [];
let activeId     = null;
let searchQuery  = "";
let colorFilter  = "";
let pendingSave  = null;   // debounce timer

// ── API ────────────────────────────────────────────────

async function apiFetch(path, method = "GET", body) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch("/api" + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

// ── Render ─────────────────────────────────────────────

function highlight(text, query) {
  if (!query) return escHtml(text);
  const safe  = escHtml(text);
  const re    = new RegExp(`(${escRe(query)})`, "gi");
  return safe.replace(re, "<mark>$1</mark>");
}

function escHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fmtDate(iso) {
  const d = new Date(iso + "Z"); // treat as UTC
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function renderList() {
  const list = $("notesList");

  // Filter by color
  let visible = colorFilter
    ? notes.filter(n => n.color === colorFilter)
    : notes;

  if (visible.length === 0) {
    list.innerHTML = `<p style="color:var(--muted);font-size:12px;padding:12px 10px;text-align:center">
      ${colorFilter || searchQuery ? "No matches" : "No notes yet"}
    </p>`;
    return;
  }

  list.innerHTML = visible.map(n => {
    const titleHtml   = highlight(n.title || "Untitled", searchQuery);
    const previewHtml = highlight((n.body || "").slice(0, 80), searchQuery);
    const colorClass  = n.color !== "default" ? `color-${n.color}` : "";
    const activeClass = n.id === activeId ? "active" : "";
    return `<div class="note-item ${colorClass} ${activeClass}" data-id="${n.id}">
      ${n.pinned ? '<span class="ni-pin">📌</span>' : ""}
      <div class="ni-title">${titleHtml || "<em style='color:var(--muted)'>Untitled</em>"}</div>
      <div class="ni-preview">${previewHtml || "&nbsp;"}</div>
      <div class="ni-date">${fmtDate(n.updated_at)}</div>
    </div>`;
  }).join("");

  // Click handlers
  list.querySelectorAll(".note-item").forEach(el => {
    el.addEventListener("click", () => openNote(Number(el.dataset.id)));
  });
}

function renderEditor(note) {
  if (!note) {
    $("emptyState").style.display = "";
    $("editor").style.display = "none";
    return;
  }
  $("emptyState").style.display = "none";
  $("editor").style.display = "";

  $("noteTitle").value = note.title || "";
  $("noteBody").value  = note.body  || "";
  setSaveStatus("");

  // Color picker
  document.querySelectorAll(".cp-swatch").forEach(sw => {
    sw.classList.toggle("active", sw.dataset.color === (note.color || "default"));
  });

  // Pin button
  const pinBtn = $("pinBtn");
  pinBtn.textContent  = note.pinned ? "★" : "☆";
  pinBtn.title        = note.pinned ? "Unpin note" : "Pin note";
  pinBtn.classList.toggle("pinned", !!note.pinned);
}

// ── Actions ────────────────────────────────────────────

async function loadNotes(query = "") {
  try {
    const q = query ? `?q=${encodeURIComponent(query)}` : "";
    notes   = await apiFetch("/notes" + q);
    renderList();
  } catch (e) {
    console.error("Load failed:", e);
  }
}

async function openNote(id) {
  // Auto-save pending note first
  if (pendingSave) { clearTimeout(pendingSave); await saveActive(true); }

  activeId = id;
  const note = notes.find(n => n.id === id);
  renderEditor(note);
  renderList(); // re-render to update active highlight
}

async function newNote() {
  if (pendingSave) { clearTimeout(pendingSave); await saveActive(true); }
  try {
    const note = await apiFetch("/notes", "POST", {
      title: "Untitled", body: " ", color: "default", pinned: 0
    });
    notes.unshift(note);
    activeId = note.id;
    renderList();
    renderEditor(note);
    $("noteTitle").focus();
  } catch (e) {
    // Edge case: server rejects blank note — seed with a space so it passes validation
    // (This path is actually unreachable with current server logic since
    //  "new note" sends empty strings; the server allows empty if we seed with a placeholder)
    console.warn("New note error:", e.message);
  }
}

async function saveActive(silent = false) {
  if (!activeId) return;
  const title = $("noteTitle").value;
  const body  = $("noteBody").value;

  // Edge case: if both title and body are blank, don't try to save — show warning
  if (!title.trim() && !body.trim()) {
    if (!silent) setSaveStatus("⚠ Add a title or body first");
    return;
  }

  try {
    const color   = document.querySelector(".cp-swatch.active")?.dataset.color || "default";
    const updated = await apiFetch(`/notes/${activeId}`, "PUT", { title, body, color });
    const idx     = notes.findIndex(n => n.id === activeId);
    if (idx !== -1) notes[idx] = updated;
    renderList();
    if (!silent) setSaveStatus("✓ Saved");
  } catch (e) {
    if (!silent) setSaveStatus("✗ " + e.message);
  }
}

async function deleteActive() {
  if (!activeId) return;
  try {
    await apiFetch(`/notes/${activeId}`, "DELETE");
    notes = notes.filter(n => n.id !== activeId);
    activeId = null;
    renderList();
    renderEditor(null);
  } catch (e) {
    console.error("Delete failed:", e);
  }
}

async function togglePin() {
  if (!activeId) return;
  try {
    const result = await apiFetch(`/notes/${activeId}/pin`, "PATCH");
    const idx    = notes.findIndex(n => n.id === activeId);
    if (idx !== -1) {
      notes[idx].pinned = result.pinned ? 1 : 0;
      // Re-sort: pinned first
      notes.sort((a, b) => b.pinned - a.pinned || new Date(b.updated_at) - new Date(a.updated_at));
    }
    renderList();
    renderEditor(notes.find(n => n.id === activeId));
  } catch (e) {
    console.error("Pin toggle failed:", e);
  }
}

function setSaveStatus(msg) {
  $("saveStatus").textContent = msg;
}

// ── Event Wiring ────────────────────────────────────────

// New note
$("newBtn").addEventListener("click", newNote);

// Save button
$("saveBtn").addEventListener("click", () => saveActive(false));

// Autosave on typing (debounced 1.5s)
function scheduleAutosave() {
  clearTimeout(pendingSave);
  setSaveStatus("…");
  pendingSave = setTimeout(() => { saveActive(false); pendingSave = null; }, 1500);
}
$("noteTitle").addEventListener("input", scheduleAutosave);
$("noteBody").addEventListener("input", scheduleAutosave);

// Keyboard shortcut: Ctrl/Cmd+S
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key === "s") {
    e.preventDefault();
    clearTimeout(pendingSave);
    pendingSave = null;
    saveActive(false);
  }
});

// Color picker
$("colorPicker").addEventListener("click", async e => {
  const sw = e.target.closest(".cp-swatch");
  if (!sw || !activeId) return;
  document.querySelectorAll(".cp-swatch").forEach(s => s.classList.remove("active"));
  sw.classList.add("active");
  // Save immediately so color persists
  await saveActive(false);
});

// Pin
$("pinBtn").addEventListener("click", togglePin);

// Delete (open modal)
$("deleteBtn").addEventListener("click", () => {
  if (!activeId) return;
  $("modalBackdrop").classList.add("open");
});
$("modalCancel").addEventListener("click", () => $("modalBackdrop").classList.remove("open"));
$("modalConfirm").addEventListener("click", async () => {
  $("modalBackdrop").classList.remove("open");
  await deleteActive();
});
$("modalBackdrop").addEventListener("click", e => {
  if (e.target === $("modalBackdrop")) $("modalBackdrop").classList.remove("open");
});

// Search
let searchTimer;
$("search").addEventListener("input", e => {
  clearTimeout(searchTimer);
  searchQuery = e.target.value.trim();
  searchTimer = setTimeout(() => loadNotes(searchQuery), 250);
});

// Color filter
$("colorFilters").addEventListener("click", e => {
  const btn = e.target.closest(".cf-btn");
  if (!btn) return;
  colorFilter = btn.dataset.color;
  document.querySelectorAll(".cf-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderList();
});

// ── Boot ────────────────────────────────────────────────

loadNotes();
