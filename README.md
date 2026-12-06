# Luma — AI chat and document workspace

Luma is a React/Vite frontend with a FastAPI backend powered by Gemini. It includes saved conversations, follow-up context, Markdown chat responses, and document tools for DOCX, PDF, TXT, CSV, XLSX, and XLSM files.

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
The workspace opens without an account-creation or sign-in screen. Luma creates a private anonymous session automatically; keep the browser's session cookie to retain access to its history. Clearing browser data or letting the 14-day session expire can make that guest history inaccessible. Use the same browser origin/host for the frontend and API during local development so the session cookie is sent.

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
5. If the frontend uses a custom domain, set `CORS_ALLOWED_ORIGINS` on the API service to the exact comma-separated production origins.

The blueprint creates:
- A Starter Python web service for the FastAPI backend (Render persistent disks require a paid plan)
- A persistent 1 GB disk for the SQLite conversation database
- A static site for the React frontend
- A health check at `/health`

The database is stored at `/var/data/chat_history.db` on the mounted disk. The disk preserves conversation records across deployments; keep the disk attached when updating the service.
On startup, if the old `/tmp/luma/chat_history.db` exists and the persistent database does not, Luma copies it using SQLite's backup API. The migration leaves the source untouched and never replaces an existing persistent database.
The API reads deployment environment variables before `.env`; `GEMINI_API_KEY` is a backend-only secret. The health check verifies SQLite availability without exposing credentials. Render is configured for secure cookies, exact frontend CORS, and disabled code execution by default.

## Accounts and data isolation

- The frontend silently provisions an anonymous workspace session on first visit. The browser receives only an HttpOnly session cookie; sessions expire after 14 days. The account registration/login API remains available for compatibility, but there is no account UI.
- Every conversation, resume, document, and project API requires a session, except health/root and account/session endpoints. Conversation reads and writes remain scoped to the session owner.
- The database migration adds users/session/rate-limit tables and a nullable conversation owner column without rebuilding or deleting existing records. Old anonymous conversations remain unassigned and are intentionally excluded from every new account; they are preserved for an administrator-assisted migration rather than exposed to the first registrant.
- Document uploads and generated project archives are processed for the authenticated request and are not retained as shared server files. Chat-attached document text is not added to conversation history.
- SQLite-backed limits are per account (and per client IP for chat): 30 chat requests/minute, 10 resume generations/hour, 5 project generations or modifications/hour, 30 document operations/hour, and 20 file uploads/hour. Registration/login are separately limited. Request bodies are capped at 16 MB, individual documents at 10 MB, and project ZIPs at 15 MB compressed/25 MB expanded.
- The Render disk is persistent for the current single API service. SQLite-backed rate limiting and history are not designed for horizontal multi-instance scaling; use a shared database and distributed limiter before adding replicas.

## Isolated project checks

The Render blueprint sets `LUMA_SANDBOX_ENABLED=false` because the Python web service does not provide a Docker daemon. Project checks therefore report `not_tested`; they never fall back to executing uploaded code on the API host.

To enable isolated checks in a deployment, use a dedicated, disposable sandbox host/service with a rootless Docker daemon, private network access, mutually authenticated TLS, no application/database/API-key secrets on that host, and only the allowlisted, preloaded sandbox images listed below. Provide the API service Docker's standard `DOCKER_HOST`, `DOCKER_TLS_VERIFY`, and `DOCKER_CERT_PATH` settings via a private service link, then explicitly set `LUMA_SANDBOX_ENABLED=true`. Never expose an unauthenticated Docker TCP socket, mount the API host filesystem, run privileged containers, enable network access for project containers, or use the API server's own host as the daemon. The runner also applies CPU/memory/PID/time limits, a read-only project mount, a read-only container filesystem, no Linux capabilities, no-new-privileges, and forced cleanup.

This repository environment currently has the Docker CLI but no reachable daemon, so no generated project code has been executed here. Live Gemini calls are also not covered by the mocked backend suite; verify the configured key and model from a controlled deployment without printing or sharing the credential.

## Backend tests

Run the isolated API and document tests with the existing backend environment:

```powershell
.\backend\.venv\Scripts\python.exe -m unittest discover -s .\backend -p "test_*.py" -v
```

These tests use a temporary SQLite database and mock Gemini generation. They cover authentication, anonymous-session isolation, ownership controls, session revocation, request/upload limits, SQLite migration, and mocked AI workflows. They do not verify live model access, provider quota, hosted Render configuration, or actual Docker execution.

## Features

- **AI document generation:** Describe a report, research paper, proposal, assignment, internship report, technical guide, meeting report, company profile, synopsis, or presentation in the Document Workspace or directly in chat. Luma selects a structure/template, asks for essential missing details, and avoids padding content to meet page counts.
- **Editable document history and exports:** Generated documents are saved as user-owned records in SQLite. Edit titles, section order/content, paragraph emphasis, heading levels, font, sizing, colors, margins, spacing, page breaks, headers/footers, tables, chart data, lists, and table of contents; regenerate individual sections; preview and export the saved version as editable DOCX, styled PDF, editable PPTX with native charts, or clean TXT.
- **Document templates:** Academic Report, Research Paper, Project Report, Business Proposal, Professional Resume, Internship Report, Technical Documentation, Meeting Report, Company Profile, and College Assignment; Auto-select is also available.
- **Existing uploads:** DOCX, PDF, PPTX, TXT, CSV, XLSX, and XLSM text can be inspected and used as context. Uploaded originals are not overwritten. DOCX/PDF/TXT resume editing remains available; uploaded PowerPoint text can be analyzed, but formatting-preserving PPTX editing and faithful DOCX-to-PDF conversion are not currently provided.
- Streaming Gemini chat with conversation context, persistent SQLite history, rename/delete, search, edit-turn branching, retry/regenerate, stop, copy, Markdown downloads, syntax-highlighted code blocks, session-only document Q&A, and TXT/PDF/DOCX exports.
- Responsive light and dark themes.
- A collapsible conversation sidebar with separate chat, resume-builder, and document-workspace navigation.
- An editable structured resume preview with recommendations kept separate from earned skills, completed projects, and certifications.
- Resume review and AI editing for DOCX, PDF, and TXT, with original/edited comparison, accept/undo, and optional resume templates; the default is to keep the original format.
- Create a structured resume from a natural-language prompt in chat or the dedicated resume builder, or use the guided details form; edit the preview and download it as PDF, DOCX, or TXT. Resume drafts and their structured data are saved with the conversation and can be reopened/exported later.
- Get role-relevant skill suggestions, project ideas, and optional certification recommendations as clearly labeled recommendations, separate from the candidate's actual skills, completed projects, and earned credentials.
- Optional reference-resume guidance for style and organization, plus complete resume creation for a pasted job role and an achievement-bullet builder grounded in user-provided facts.
- A resume-quality checklist, fictional sample for first-time users, progress feedback, and controls to remove resume files from the current workspace.
- A Project Studio that asks Gemini for complete multi-file projects and ZIP downloads, or applies requested changes to an uploaded ZIP while preserving untouched files. Readable source is sent to Gemini only after the user confirms; common secret/config files and recognizable tokens are excluded or redacted.
- Optional project checks use a Docker-only sandbox with no network, a read-only project mount, resource limits, and no host credentials. They are reported as not tested when Docker or the preloaded Python/Node image is unavailable; generated code is never run on the backend host.
- Resume certification recommendations can link only to a curated set of official provider/Coursera pages; recommendations remain separate from earned credentials.
- Uploads are size/type checked and processed in memory; conversation text is stored in SQLite (locally at `backend\chat_history.db`, or on Render at `/var/data/chat_history.db`).

Document uploads accept PDF, DOCX, TXT, CSV, XLSX, and XLSM. CSV and spreadsheet content is extracted into bounded text for analysis and chat Q&A; resume-specific editing remains limited to PDF, DOCX, and TXT. Attached chat documents stay in browser memory and are not written to SQLite; reattach a document after starting a new session.

Project ZIP uploads are limited to 15 MB compressed and 25 MB expanded. Project archives are checked for unsafe paths, symlinks, encrypted files, duplicate entries, and oversized files. Modification keeps original archive contents in the returned ZIP, but omits secret-looking files, generated directories, binaries, and oversized files from Gemini's analysis context. Do not upload secrets or code you cannot share. Project checks require a reachable Docker daemon and preloaded `python:3.13-alpine`, `node:22-alpine`, or `eclipse-temurin:21-jdk-alpine` image; the Render blueprint does not provide a Docker daemon, so those checks are not available in the default deployment.

DOCX edits keep the original paragraph/table structure and styles unless reformatting is requested or a template is selected; complex inline formatting can still change. PDF exports retain the original page layout and formatting when the source structure is preserved. Reformatting or applying another template rebuilds the PDF. Scanned PDFs without selectable text need OCR before upload; OCR is not included. Reference resumes guide style and organization only; personal details and factual claims are not copied. Job matching distinguishes missing resume evidence from lacking a skill, and achievement suggestions use only information the user supplies.
