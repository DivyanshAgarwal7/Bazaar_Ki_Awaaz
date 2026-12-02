# Bazaar Ki Awaaz

Bazaar Ki Awaaz is a multilingual AI business assistant for small Indian shops.

## Working MVP

This project includes a FastAPI backend, SQLite persistence, real Gemini API calls, and a dashboard for inventory insights and owner-approved actions. The Gemini key is read from `GEMINI_API_KEY` and is never stored in the repository.

The working flow demonstrates:

- Hindi, Marathi, Hinglish, and English business updates
- Gemini structured extraction of sales and inventory events
- Persistent inventory and sales records
- Stockout and slow-moving-product alerts
- Recommendations with owner approval
- Real multilingual promotional offer generation
- Conversational questions about the shop
- Browser voice input when supported

## Run locally

From this folder:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` in `.env`, then run:

```powershell
uvicorn backend.main:app --reload --port 8080
```

Open [http://localhost:8080](http://localhost:8080). The backend seeds a demo catalog on first run. Set `DATABASE_PATH` if you want to choose a persistent SQLite file.

## Deploy to Cloud Run

After authenticating with `gcloud` and selecting your Google Cloud project:

```powershell
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud run deploy bazaar-ki-awaaz --source . --region asia-south1 --allow-unauthenticated --set-env-vars GEMINI_MODEL=gemini-2.5-flash,GEMINI_API_KEY=YOUR_KEY
```

For production, store `GEMINI_API_KEY` in Secret Manager instead of passing it directly on the command line.

## Next phase

1. React component structure and authentication.
2. PostgreSQL/Cloud SQL persistence.
3. Multiple shop accounts and role-based access.
4. Production speech-to-text and richer approval actions.
