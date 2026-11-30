# Bazaar Ki Awaaz

Bazaar Ki Awaaz is a lightweight prototype of a multilingual AI business assistant for small Indian shops.

## prototype

This version is intentionally frontend-only so it can be demonstrated without API keys, a database, or deployment configuration. It demonstrates the product experience:

- Hindi, Marathi, and English business updates
- Gemini-style structured understanding of a shop update
- Inventory and sales snapshot
- Stockout and slow-moving-product alerts
- AI recommendations with owner approval
- Multilingual promotional offer generation
- Responsive dashboard for desktop and mobile

## Run locally

From this folder, start any static web server. For example:

```powershell
python -m http.server 5173
```

Then open [http://localhost:5173](http://localhost:5173).

## Next phase after selection

The prototype can be extended with:

1. React component structure and a FastAPI backend.
2. Gemini structured output and function calling.
3. PostgreSQL/Cloud SQL persistence.
4. Authentication and multiple shop accounts.
5. Real speech input and owner-approved actions.
