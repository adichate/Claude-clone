# Luma — AI chat and document workspace

Luma is a React/Vite frontend with a FastAPI backend powered by Gemini. It includes saved conversations, follow-up context, Markdown chat responses, and a document workspace for DOCX, PDF, and TXT files.

## Run locally

Use two PowerShell terminals from the project folder.

### Terminal 1 — backend

The project already has a virtual environment at `backend\.venv`. Install its dependencies and start FastAPI:

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r .\backend\requirements.txt
.\backend\.venv\Scripts\python.exe -m uvicorn app:app --app-dir .\backend --reload
```

Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey), then copy `backend\.env.example` to `backend\.env` and replace the placeholder with your actual key locally. Streaming chat, resume reviews, and document edits use the faster `gemini-3.1-flash-lite` model by default. Set `GEMINI_FAST_MODEL` to a model available to your account if needed; other non-streaming generation uses `GEMINI_MODEL` (`gemini-3.8-flash` by default). Keep this file private; do not put the key in frontend files or share it in chat. The backend reads these settings when it starts.

The API health check is available at `http://127.0.0.1:8000/health`.
If chat returns an AI-service error, check privately that the key in `backend\.env` is valid and enabled for the configured model, then restart the backend. If the key was shared or exposed, revoke it and create a replacement before using the app. Never paste the key into chat or frontend code.
Gemini requests time out after 30 seconds; resume reviews use a low-latency model, are kept concise, and can be retried if Gemini is unavailable.

### Terminal 2 — frontend

```powershell
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175`. If the server is already running on that port, use its existing browser tab instead of starting another copy. If your PowerShell execution policy blocks `npm`, use `npm.cmd` as shown.

To point the frontend at a different backend, set `VITE_API_URL` in a local Vite environment file; the default is `http://127.0.0.1:8000`.

## Deploy to Render

1. Push this repository to GitHub.
2. In Render, choose **New > Blueprint** and select the repository.
3. Set `GEMINI_API_KEY` when Render prompts for the API service secret.
4. After both services are created, replace the placeholder frontend URL in `render.yaml` only if your service names differ.
5. Optionally set `CORS_ALLOWED_ORIGINS` on the API service to an exact comma-separated list of production frontend origins.

The blueprint creates:
- A Python web service for the FastAPI backend
- A persistent 1 GB disk for the SQLite conversation database
- A static site for the React frontend
- A health check at `/health`

## Backend tests

Run the isolated API and document tests with the existing backend environment:

```powershell
.\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend -p "test_*.py" -v
```

These tests use a temporary SQLite database and mock the Gemini response generation. They do not verify account credentials, model availability, quota, or live Gemini responses.

## Features

- Streaming Gemini chat with conversation context, persistent SQLite history, rename/delete, search, edit-turn branching, retry/regenerate, stop, and copy actions.
- Responsive light and dark themes.
- Resume review and AI editing for DOCX, PDF, and TXT, with original/edited comparison, accept/undo, and optional Modern, Classic, or Minimal exports; the default is to keep the original format.
- Create a structured, downloadable resume directly from a chat message or from basic user-provided details; resume drafts and their structured data are saved with the conversation and can be reopened/exported later.
- Get role-relevant skill suggestions and project ideas as clearly labeled recommendations, separate from the candidate's actual skills and completed projects.
- Optional reference-resume guidance for style and organization, plus complete resume creation for a pasted job role and an achievement-bullet builder grounded in user-provided facts.
- A resume-quality checklist, fictional sample for first-time users, progress feedback, and controls to remove resume files from the current workspace.
- Uploads are size/type checked and processed in memory; conversation text is stored in `backend\chat_history.db`.

DOCX edits keep the original paragraph/table structure and styles unless reformatting is requested or a template is selected; complex inline formatting can still change. PDF exports retain the original page layout and formatting when the source structure is preserved. Reformatting or applying another template rebuilds the PDF. Scanned PDFs without selectable text need OCR before upload; OCR is not included. Reference resumes guide style and organization only; personal details and factual claims are not copied. Job matching distinguishes missing resume evidence from lacking a skill, and achievement suggestions use only information the user supplies.
