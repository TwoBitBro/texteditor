# Textbook Helper AI

An interactive **3D Digital Library & AI Learning Platform** built for students (North Bengal AI Hackathon 2026).

Upload a PDF, image, Word document (`.docx`), text file (`.txt`/`.md`/`.csv`), or paste a textbook passage to transform it into a complete multilingual study experience inside an interactive 3D book.

## Features
- **Automatic Input Language Detection (`POST /api/detect-language`):** Instantly detects English, Bengali (`বাংলা`), Hindi (`हिन्दी`), Mixed-language documents, Roman-script **Benglish**, and **Hinglish** locally (zero API cost), asking for confirmation when confidence is low.
- **5 Output Languages (Full Raw Passage + Summary + Rap + Quiz):** `English`, `বাংলা` (natural Cholit Bangla), `हिन्दी` (simple bolchal Hindi), `Hinglish`, and **`Benglish`** (natural Bengali in Roman script mixed with English school terms).
- **Nine-Book 3D Physical Library (`static/js/three-library.js`):** Interactive Three.js pile of 9 uniquely bound physical books (`Main`, `English`, `Hindi`, `Bangla`, `Hinglish`, `Benglish`, `Study`, `Quiz`, `AI Rap`) with gravity drop entrance (triggered by user actions, never auto-played on load), smooth book-switching arcs that mask translation loading, raycast hover tooltips, and automatic WebGL/CSS fallback.
- **Document-Grounded Visual Intelligence (`POST /api/images`):** Fetches real CC/Public Domain educational diagrams via Wikipedia Search + REST Summary API and embeds them directly inside book pages beside their explanation (reused across all 5 translated books with zero duplicate API calls).
- **Source-Grounded "Ask This Book" (`POST /api/ask`):** Mini Q&A tutor inside the Study Book that answers strictly from the uploaded passage in the selected output language and cites a supporting quote — or clearly says when a detail is missing from the source.
- **Language & Tone Studio (`POST /api/rewrite`):** Translate between English, Bengali, and Hindi in either direction, or rewrite in basic, polite, or professional wording while preserving the original meaning.
- **Hackathon Extras:** 1-click **Judge Demo** (`Photosynthesis` + real diagram), recent-chapter **Document History** (`localStorage` key `th-history`, max 6), and a **Review Weak Topics → Study Book** button on non-perfect quiz scores.
- **Dynamic Smart-Limit Memory Quiz (`POST /api/quiz`):** By default, AI analyzes the passage and chooses an appropriate number of questions; learners can instead select **`5` / `10` / `15` / `20`**. Enforces content-based ceilings based on word count, sentence structure, and distinct concepts — explaining clearly when a request exceeds capacity. Zero-scroll pagination inside the 3D book (`1` question per page, `2` per spread, dedicated `‹ Prev Q` / `Next Q ›` footer controls).
- **Learn Through Videos (`POST /api/videos`):** Extracts subject, chapter, and subtopics. Uses **YouTube Data API v3** when `YOUTUBE_API_KEY` is set; otherwise provides honest verified search links across **Khan Academy**, **DIKSHA**, **SWAYAM**, **IIT-PAL**, and **YouTube Education** (never invents video URLs).
- **Previous Year Questions (`POST /api/pyq`):** Supports **CBSE, ICSE, WBBSE, WBCHSE, JEE, NEET** with academic level and year-window filters (`3 / 5 / 10 / all years`). Strictly separates **Category A (Official Board Archives / Verified PYQs)** from **Category B (Clearly-labeled AI-Generated Exam-Style Practice MCQs & Descriptive Questions)**.
- **3D Interactive Book Experience:** Water-drop opening sequence, layered tucked silk bookmarks (Chapters left, Languages right), open-book page riffle during initial AI processing, current pages kept visible while a language edition loads, full-content cloned 3D page turns, light/dark adaptive covers, AI Rap + Web Audio beat studio + **expressive Gemini TTS** (with standard gTTS fallback), `.txt` download, and Privacy Policy (`/privacy`).

## Environment Variables
| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI mode) | Server-side Google AI Studio API key. Never exposed to the browser. |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (automatic fallback to `gemini-3.1-flash-lite` and `gemini-3.1-flash-lite-preview`). |
| `GEMINI_TTS_MODEL` | Optional | Defaults to `gemini-3.8-flash-tts` for expressive AI rap narration. |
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
2. Import the repo in Vercel and add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `GEMINI_TTS_MODEL`, `YOUTUBE_API_KEY`) under **Project Settings → Environment Variables**.
3. Deploy — Vercel serves Flask directly on `/`, `/privacy`, and `/api/*`.

## Tests
```powershell
python test_app.py
```
