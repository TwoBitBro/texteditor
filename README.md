# Textbook Helper AI

An interactive **3D Digital Library & AI Learning Platform** built for students (North Bengal AI Hackathon 2026).

Upload a PDF, image, Word document (`.docx`), text file (`.txt`/`.md`/`.csv`), or paste a textbook passage to transform it into a complete multilingual study experience inside an interactive 3D book.

## Features
- **Automatic Input Language Detection (`POST /api/detect-language`):** Instantly detects English, Bengali (`বাংলা`), Hindi (`हिन्दी`), Mixed-language documents, Roman-script **Benglish**, and **Hinglish** locally (zero API cost), asking for confirmation when confidence is low.
- **5 Output Languages (Full Raw Passage + Summary + Rap + Quiz):** `English`, `বাংলা` (natural Cholit Bangla), `हिन्दी` (simple bolchal Hindi), `Hinglish`, and **`Benglish`** (natural Bengali in Roman script mixed with English school terms).
- **Dynamic Smart-Limit Memory Quiz (`POST /api/quiz`):** Choose **`5` / `10` / `15` / `20` questions** (default `5`). Enforces real content-based ceilings based on word count, sentence structure, and distinct concepts — explaining clearly when a request exceeds capacity. Paginated cleanly inside the 3D book (`4` questions per spread).
- **Learn Through Videos (`POST /api/videos`):** Extracts subject, chapter, and subtopics. Uses **YouTube Data API v3** when `YOUTUBE_API_KEY` is set; otherwise provides honest verified search links across **Khan Academy**, **DIKSHA**, **SWAYAM**, **IIT-PAL**, and **YouTube Education** (never invents video URLs).
- **Previous Year Questions (`POST /api/pyq`):** Supports **CBSE, ICSE, WBBSE, WBCHSE, JEE, NEET** with academic level and year-window filters (`3 / 5 / 10 / all years`). Strictly separates **Category A (Official Board Archives / Verified PYQs)** from **Category B (Clearly-labeled AI-Generated Exam-Style Practice MCQs & Descriptive Questions)**.
- **3D Interactive Book Experience:** Water-drop opening sequence, layered tucked silk bookmarks (Chapters left, Languages right), continuous open-book page riffle during AI processing, full-content cloned 3D page turns, light/dark adaptive covers, AI Rap + Web Audio beat studio + **real Bangla/Hindi/English Cloud Voice (`gTTS`)**, `.txt` download, and Privacy Policy (`/privacy`).

## Environment Variables
| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI mode) | Server-side Google AI Studio API key. Never exposed to the browser. |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (automatic fallback to `gemini-3.1-flash-lite` and `gemini-3.1-flash-lite-preview`). |
| `YOUTUBE_API_KEY` | Optional | Enables live verified YouTube video cards in `/api/videos`. |

*(Without `GEMINI_API_KEY`, the app still runs in offline demo mode for `.txt`/`.docx` extraction, English word-based notes, dynamic quiz, and official links. Translated editions, including Benglish, require `GEMINI_API_KEY`.)*

## Run Locally
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # then add GEMINI_API_KEY
python app.py
```
Open `http://127.0.0.1:5000`.

## Deploy on Vercel
Already configured via [vercel.json](vercel.json) (`app.py`, `maxDuration: 300`, `includeFiles: "{templates/**,static/**}"`).
1. Push your repo to GitHub (never commit `.env`).
2. Import the repo in Vercel and add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `YOUTUBE_API_KEY`) under **Project Settings → Environment Variables**.
3. Deploy — Vercel serves Flask directly on `/`, `/privacy`, and `/api/*`.

## Tests
```powershell
python test_app.py
```
