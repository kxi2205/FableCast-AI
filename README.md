# Fablecast AI

**Create AI characters. Write worlds. Recast any story.**

Fablecast AI is a free-to-build, startup-ready interactive AI character & recastable storytelling platform combining Character.ai-style bots, doc-style story writing with hybrid character/role extraction, dynamic role recasting, Hybrid Vector + Lexical RAG memory, `.txt`/`.pdf`/`.epub` book importing, and publishable playthroughs.

---

## Tech Stack (100% Free-Tier Ready)

- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Tiptap Rich Document Editor
- **Backend**: Python 3.12 + FastAPI + SQLAlchemy Async (`uv`)
- **Database & RAG**: SQLite locally (swaps cleanly to PostgreSQL + `pgvector` for scale), Hybrid Vector + Lexical RAG (`gemini-embedding-001` with deterministic local vector fallback)
- **LLM Router**: Swappable provider layer with automatic failover (**Google Gemini** free tier → **Groq** free tier → built-in **Demo Engine**)

---

## Core Features (All 4 Phases Complete)

- **Phase 1 — Character Studio, Auth, Personas & Multi-Mode Chat**:
  - JWT auth & reusable User Personas (`{{user}}`).
  - Character Studio aligned with Character.ai & Character Card V2 (Basic + Advanced tabs, swipeable Alternate Greetings, Lorebooks, Visibility, `Allow Story Recasting`, and 1-click CCv2 `.json` Import/Export).
  - Multi-Mode Chat: **Split Scene** (separated Speech Bubbles + Plot/Action Continuation cards), **User-Led Plot** (Director Mode), and **Classic RP**.
- **Phase 2 — Doc-Style Story Studio, Hybrid Cast Detection & Role Recasting**:
  - Tiptap rich document editor (Bold, Italic, Underline, Headings, Blockquotes, Scene Dividers, Multi-Chapter sidebar, Word Count).
  - Live Cast & Roles side panel + Incremental per-chapter cast scanner + Publish-Time Cast Verification modal.
  - **Role Casting Lobby**: Cast any platform Character Bot into Male Lead, Female Lead, Supporting, or Antagonist slots (unfilled slots fall back to author defaults), or step into a role yourself. Cast bots stay faithful to their true personalities and organically bend the plot.
- **Phase 3 — Hybrid RAG Memory & Book / Novel Importer**:
  - Scoped RAG indexing across `story_knowledge`, `character_knowledge`, and `session_memory` with automatic rolling memory consolidation every 8 turns + a **Storyline Memory Drawer** to pin canon facts.
  - **Import Hub**: Upload `.txt`, `.pdf`, or `.epub` novels/short stories (or paste text) to auto-split chapters, extract recastable roles, and index into RAG.
- **Phase 4 — Publish Playthroughs, Cast Credits & Cosmic Glassmorphic UI**:
  - One-click **Publish Playthrough** with automatic Cast & Creator Credits.
  - Public **Community Reads Feed** (`/playthroughs`), distraction-free **Playthrough Reader View** (`/playthroughs/:id`), and unified **Likes & Bookmarks** across Characters, Stories, and Playthroughs.

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)

```powershell
cd backend
uv sync --python 3.12
# Copy .env.example to .env and add GEMINI_API_KEY and/or GROQ_API_KEY
uv run uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Run Automated Tests

```powershell
cd backend
uv run pytest -v
```
