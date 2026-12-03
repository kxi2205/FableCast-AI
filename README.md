# Fablecast AI

**Create AI characters. Write worlds. Recast any story.**

Fablecast AI is an interactive AI character & recastable storytelling platform combining Character.ai-style bots, clean separated speech vs. plot-action scenes, doc-style story authoring with hybrid character/role extraction, RAG narrative memory, and book/novel importing.

---

## Tech Stack (100% Free-Tier Ready)

- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4
- **Backend**: Python 3.12 + FastAPI + SQLAlchemy Async (`uv`)
- **Database**: SQLite locally (swaps cleanly to PostgreSQL/Supabase in production)
- **LLM Router**: Swappable provider layer supporting **Google Gemini** (free tier), **Groq** (free tier), and a built-in **Demo Engine** (works out of the box with zero API keys).

---

## Implemented in Phase 1

- **JWT Auth & Profiles**: Signup, login, persistent sessions.
- **User Personas**: Reusable identities (`{{user}}`) that characters recognize across chats.
- **Character Studio (Character.ai + Character Card V2 aligned)**:
  - Basic Profile: Name, Tagline, Avatar, Short Description, Greeting, swipeable Alternate Greetings, Tags, Content Rating, Visibility (`public` / `unlisted` / `private`), and `Allow Story Recasting`.
  - Deep Personality: Traits, Appearance, Backstory, Scenario, Speaking Style, Example Dialogues, Deep Definition, Hard Rules, and Lorebook Entries.
  - 1-click **Character Card V2 (`.json`) Import & Export**.
- **Multi-Mode Character Chat**:
  - **Split Scene Mode**: Separated Character Speech Bubbles + clean Plot/Action Continuation cards.
  - **User-Led Plot Mode**: Direct your own plot/stage directions while bots react strictly in-character.
  - **Classic RP Mode**: Traditional combined `*action*` & dialogue bubble.

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)

```bash
cd backend
uv sync --python 3.12
# Optional: copy .env.example to .env and add GEMINI_API_KEY or GROQ_API_KEY
uv run uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Run Backend Tests

```bash
cd backend
uv run pytest -v
```

---

## Roadmap

- **Phase 2**: Doc-Style Story Editor (Tiptap), Live Cast Panel, Hybrid Incremental + Publish-Review Cast Detection, Casting Lobby & Multi-Character Story Playthroughs.
- **Phase 3**: ChromaDB RAG Memory Engine + `.txt`/`.pdf`/`.epub` Book & Novel Importer.
- **Phase 4**: Publishable Playthroughs with Cast Credits & Community Reader Feed.
