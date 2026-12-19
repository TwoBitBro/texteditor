# Textbook Helper AI

An interactive **3D Digital Library & Living Book** web app built for the **North Bengal AI Hackathon 2026**.

Upload a PDF, image, Word document (`.docx`), text file (`.txt`/`.md`), or paste a textbook passage — open the 3D book and let Gemini transform it into:
- **Full raw-passage translation** in natural, everyday **English**, **বাংলা (Cholit Bangla)**, **हिन्दी (simple bolchal Hindi)**, and **Hinglish**
- **Auto-detected chapter topic** & **AI-generated section headers** (shown in brackets below original headers)
- **3 simplified key notes** with interactive read-tracking
- **4-line AI Memory Rap** with a **built-in Web Audio beat synthesizer** (`Boom-Bap`, `Lo-Fi`, `Trap`, `Beat Off`), tempo & volume sliders, vocal ducking, and **real Bangla / Hindi / English Cloud Voices (`gTTS`)** + browser voices
- **3-question interactive Memory Quiz** with instant explanations, audio chimes, score seal, and confetti celebration
- **Downloadable `.txt` study sheet** & built-in **Privacy Policy** (`/privacy`)

## Stack
- **Frontend:** Pure HTML / CSS 3D transforms / Canvas 2D particles / modular vanilla JS (zero build step)
- **Backend:** Python Flask + Google Gemini API (`gemini-3.5-flash-lite` with automatic fallbacks) + `gTTS`
- **Privacy:** API keys live strictly in `.env` on the server (never committed or sent to the browser)

## Run Locally
1. Install Python 3.10+ and open a terminal in this folder.
2. Create and activate a virtual environment:
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
3. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and add your Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey):
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
5. Start the server and open `http://127.0.0.1:5000`:
   ```powershell
   python app.py
   ```

No API key? The app still runs in **offline demo mode** (word-based notes/quiz, `.txt`/`.docx` extraction works locally).

## Deploy to Vercel
1. Make sure the GitHub repository is **private** before pushing code. This protects the source, but does not replace keeping API keys out of Git.
2. In Vercel, import the private GitHub repository and grant Vercel access to it. Keep the project root set to this folder; the Flask app is detected from `app.py` and dependencies from `requirements.txt`.
3. In **Project Settings → Environment Variables**, add `GEMINI_API_KEY` for Production (and Preview if needed). Optionally add `GEMINI_MODEL`. Never put the key in source code or `vercel.json`.
4. Deploy, then check `https://<your-deployment-domain>/api/health`. Confirm `ok` and `ai` are `true`; generate a sample translation/quiz and test file extraction and audio separately.

`vercel.json` configures the Flask function and includes the templates/static assets. Vercel provides a deployment URL rather than a dedicated IP address; its edge IPs are shared and may change.

## Tests
```powershell
python test_app.py
```

## Project Layout
- `app.py` — Flask routes (`/`, `/privacy`, `/api/health`, `/api/extract`, `/api/generate`, `/api/tts`), Gemini fallback & error mapping, validation
- `templates/index.html` — 3D Digital Library, dual-book Showcase, open 4-spread interactive book, water-drop opening stage
- `templates/privacy.html` — Privacy Policy matching the dual Evening Library / Daylight Reading Room theme
- `static/style.css` — Dual-theme CSS 3D book engine, layered silk bookmarks, full-page turn & open riffle animations
- `static/js/` — Modular components: `particles.js`, `audio-engine.js`, `book-showcase.js`, `book-components.js`
- `static/app.js` — App orchestrator, language edition cache, copy/download handlers, and API calls
