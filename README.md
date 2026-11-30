# TabTidy — Your Browser's Digital Declutterer

TabTidy is a lightweight web app for saving links, organizing them into collections, searching saved links, and restoring browsing sessions. It runs on Python and Flask for page delivery and server-side URL validation/normalization, while storing all user data locally in the browser using `localStorage`—no account or database required.

## Core Features

- **Save & Validate Links:** Add links manually with a title and URL. Fields are validated and normalized server-side via Flask (`http` and `https` URLs only).
- **Collections Management:** Create, rename, and delete collections, assign new links to a collection, and move existing links between collections.
- **Search & Filter:** Search saved links by title or URL, filter by collection (including *All Links* and *Uncategorized*), and open or delete links.
- **Browsing Sessions:** Save a snapshot of any collection as a session and click **Restore** to reopen its links in new browser tabs, with helpful fallback guidance if the browser blocks popups.
- **Browser Persistence:** Collections, links, and saved sessions persist across page refreshes in browser `localStorage` (`tabtidy_v1`).

## Architecture

```text
Browser UI (HTML/CSS/Vanilla JS + LocalStorage)
   └──► Flask Routes (/api/validate-link, /api/validate-collection)
          └──► Server-side validation & URL normalization
                 └──► JSON result returned to browser & saved to LocalStorage
```

- **Flask (`app.py`)** serves `templates/index.html`, `/health`, and stateless validation endpoints (`POST /api/validate-link`, `POST /api/validate-collection`). Flask does **not** store links, collections, or sessions on the server.
- **Browser (`static/script.js`)** manages state, renders the UI, and persists data in `localStorage`.

## Project Structure

```text
app.py
requirements.txt
.gitignore
README.md
templates/
  index.html
static/
  style.css
  script.js
```

## Run Locally

### Prerequisites

- Python 3.10+

### Setup & Start (Windows PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

### Setup & Start (macOS / Linux)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

Open `http://127.0.0.1:5000` in your browser.

To run with Flask debug mode enabled locally:

```powershell
$env:FLASK_DEBUG="true"
python app.py
```

## Deploying to GitHub & Render

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial TabTidy MVP"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 2. Deploy as a Web Service on Render

1. In Render, create a new **Web Service** connected to your GitHub repository.
2. Configure the service settings:
   - **Runtime:** `Python 3`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
   - **Health Check Path:** `/health`
3. Deploy the service. Render automatically sets the `PORT` environment variable, which `gunicorn` and `app.py` respect.

> **Note:** Because TabTidy persists user data in browser `localStorage`, each visitor's links, collections, and sessions remain private to their own browser.
