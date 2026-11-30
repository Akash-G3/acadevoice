# AcadeVoice

Voice-first assistant for students: speak a task, get a confirmation preview, and upload college
notices to get a plain-English explanation plus suggested tasks.

```
frontend (React + Vite)  ->  backend (Express + Prisma)  ->  PostgreSQL
                                   |-> Whisper service (faster-whisper, Python, :8001)
                                   |-> Gemini API
```

## Quick start (Docker, one command)

```bash
docker compose up --build
```

Open http://localhost:3000. No `.env` file or API key is needed to start. To enable the AI features,
copy `.env.example` to `.env` and set `GEMINI_API_KEY` (free key: https://aistudio.google.com/apikey).
Without it the app still opens and AI actions show a "key not set" message.
The first start downloads the speech model (`base`, ~150 MB), so voice input may take a minute to become ready.

## Run it without Docker (about 10 minutes the first time)

You need Node 20+, Python 3.9+, and a free Gemini API key from https://aistudio.google.com/apikey

**1. Database**: use any local PostgreSQL (database `acadevoice`, user/password `acadevoice`), or run only the DB container:
```bash
docker compose run -d --publish 5432:5432 db
```

**2. Whisper service** (first start downloads the model, ~460 MB for `small`)
```bash
cd whisper-service
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8001
```
Optional env vars: `WHISPER_MODEL=base` (faster, less accurate), `WHISPER_LANGUAGE=hi` for Hindi,
`WHISPER_LANGUAGE=` (empty) to auto-detect. Default is `small` + English.

**3. Backend**
```bash
cd backend
cp .env.example .env        # then paste your GEMINI_API_KEY
npm install
npx prisma db push          # creates the tables
npm run dev                 # http://localhost:4000
```

**4. Frontend**
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```
Use Chrome or Edge on `localhost` (browsers only allow the microphone on localhost or HTTPS).

## Demo script

| Scenario | What to do |
|---|---|
| A. Voice task | Press the mic, say "Remind me to submit my scholarship application tomorrow at 11 AM", stop, check the preview, Save |
| B. Document | "Understand a document" tab, upload `demo/sample-scholarship-notice.pdf` |
| B+. Read aloud | On the results, press "Listen to this" (uses the browser's built-in voice, works offline; press again to stop) |
| C. Suggestions | Click "Add as task" on a suggestion, adjust, "Add to my tasks" |
| D. Reminder | Create a task with a reminder 1-2 minutes ahead; the banner appears within ~25 s of the time |
| Clarification | Say "Remind me to pay the exam fee" (no time) and the app asks when |

Tip for the live demo: do one voice run beforehand so the Whisper model is loaded and warm.

## How the important parts work

- **Time**: the database stores real instants. The API and UI use IST wall-clock strings
  (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`). All conversion lives in `backend/src/time.ts`. Gemini is given
  today's date, the weekday, and a 14-day calendar so it doesn't do date arithmetic.
- **AI never saves**: `/api/ai/*` only returns a draft. The frontend shows an editable form; only the
  Save button calls `POST /api/tasks`. Manual, voice/text and document-suggested tasks all use that same
  endpoint and the same `TaskDraftForm` component.
- **AI output is validated** with zod. Invalid dates are dropped, past reminder times trigger a
  clarification question, and Gemini calls retry once.
- **Documents**: PDFs with real text are extracted with `pdf-parse`; scanned PDFs and images are sent
  to Gemini directly (no Tesseract needed). File type is checked from the file's actual bytes, files are
  held in memory only (10 MB limit) and never written to disk. Facts (dates, details, requirements) are
  shown separately from AI suggestions in the UI.
- **Read aloud**: `ReadAloud.tsx` uses the browser's `speechSynthesis` (en-IN). It reads only the document's facts, never the AI suggestions. Voice quality depends on the voices installed on the device.
- **Reminders**: `node-cron` runs every 15 s and flips due reminders to `triggered` (also once at
  startup, to catch missed ones). The frontend polls every 10 s. Completing a task closes its reminder;
  nothing is ever deleted automatically.

## Known limits (prototype)

- No login: everyone shares one task list.
- Whisper accuracy depends on accent and background noise; users can use "Fix my words" on the preview.
- A task has at most one reminder; no recurring reminders.
- Uses `prisma db push` instead of migrations.
