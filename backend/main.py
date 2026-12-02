from __future__ import annotations

import json
import os
import sqlite3
import unicodedata
from datetime import date, datetime
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from dotenv import load_dotenv

load_dotenv()
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = Path(os.getenv("TEMP", "/tmp")) / "bazaar-ki-awaaz.db"
DB_PATH = Path(os.getenv("DATABASE_PATH", str(DEFAULT_DB)))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


class Item(BaseModel):
    product_name: str
    action: Literal["sale", "stock_in", "stock_out", "low_stock", "unknown"]
    quantity: float | None = None
    unit: str | None = None
    unit_price: float | None = None


class BusinessUpdate(BaseModel):
    language: Literal["english", "hindi", "marathi", "hinglish", "unknown"]
    items: list[Item]
    event_date: str | None = None
    summary: str
    confidence: float = Field(ge=0, le=1)
    needs_clarification: bool = False
    clarification_question: str | None = None


class UpdateRequest(BaseModel):
    message: str = Field(min_length=2, max_length=2000)


class OfferRequest(BaseModel):
    language: Literal["Hindi", "Marathi", "English"]
    product: str = "Parle-G biscuits"
    context: str = "The product is moving slowly and needs a friendly promotion."


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


def database() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database() -> None:
    with database() as connection:
        connection.executescript("""
        CREATE TABLE IF NOT EXISTS products (
          id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, category TEXT NOT NULL,
          unit TEXT NOT NULL, selling_price REAL NOT NULL, stock REAL NOT NULL DEFAULT 0,
          low_stock_threshold REAL NOT NULL DEFAULT 10, average_daily_sales REAL NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS sales (
          id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL REFERENCES products(id),
          quantity REAL NOT NULL, unit_price REAL, source_text TEXT NOT NULL, sold_on TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS recommendations (
          id INTEGER PRIMARY KEY AUTOINCREMENT, recommendation_type TEXT NOT NULL,
          product_id INTEGER REFERENCES products(id), title TEXT NOT NULL, description TEXT NOT NULL,
          suggested_quantity REAL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL
        );
        """)
        if connection.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
            connection.executemany(
                "INSERT INTO products (name, category, unit, selling_price, stock, low_stock_threshold, average_daily_sales) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [("Cold drink", "Beverages", "bottle", 40, 12, 20, 10), ("Parle-G biscuits", "Biscuits", "packet", 10, 38, 12, 0.8), ("Potato chips", "Snacks", "packet", 20, 56, 15, 25), ("Tea powder", "Beverages", "packet", 180, 24, 8, 8)],
            )
        if connection.execute("SELECT COUNT(*) FROM sales").fetchone()[0] == 0:
            ids = {row["name"]: row["id"] for row in connection.execute("SELECT id, name FROM products")}
            today = date.today().isoformat()
            connection.executemany(
                "INSERT INTO sales (product_id, quantity, unit_price, source_text, sold_on) VALUES (?, ?, ?, ?, ?)",
                [(ids["Cold drink"], 20, 40, "Seeded demo data", today), (ids["Potato chips"], 31, 20, "Seeded demo data", today), (ids["Tea powder"], 12, 180, "Seeded demo data", today), (ids["Parle-G biscuits"], 4, 10, "Seeded demo data", today)],
            )


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    return "".join(c for c in value if c.isalnum() or c == " ").strip()


def find_product(name: str, products: list[sqlite3.Row]) -> sqlite3.Row | None:
    wanted = normalize(name)
    aliases = {"cold drink": {"cold drinks", "soft drink", "coldrink"}, "parle g biscuits": {"parle g", "biscuits", "biscuit"}, "potato chips": {"chips", "crisps"}, "tea powder": {"tea", "chai", "chai patti"}}
    for product in products:
        canonical = normalize(product["name"])
        if wanted == canonical or wanted in aliases.get(canonical, set()) or canonical in wanted:
            return product
    return None


def gemini() -> Any:
    import google.genai as genai

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="Gemini is not configured. Set GEMINI_API_KEY.")
    return genai.Client(api_key=key)


def extract(message: str) -> BusinessUpdate:
    from google.genai import types

    with database() as connection:
        catalog = [row["name"] for row in connection.execute("SELECT name FROM products")]
    prompt = f"""You extract facts for Bazaar Ki Awaaz, a multilingual Indian shop assistant. Extract only facts explicitly present; never invent quantities, prices, or dates. Catalog: {', '.join(catalog)}. Use sale for sold items, stock_in for purchased stock, stock_out for damaged/removed stock, and low_stock when stock is said to be low without a quantity. Understand Hindi, Marathi, Hinglish and English. Keep summary concise and in the user's language. Message: {message}"""
    response = gemini().models.generate_content(model=MODEL_NAME, contents=prompt, config=types.GenerateContentConfig(temperature=0.1, response_mime_type="application/json", response_schema=BusinessUpdate.model_json_schema()))
    return BusinessUpdate.model_validate_json(response.text)


def apply_update(parsed: BusinessUpdate, source_text: str) -> list[str]:
    applied: list[str] = []
    with database() as connection:
        products = connection.execute("SELECT * FROM products").fetchall()
        for item in parsed.items:
            product = find_product(item.product_name, products)
            if not product:
                applied.append(f"Could not match {item.product_name} to the catalog.")
                continue
            quantity = item.quantity or 0
            if item.action == "sale" and quantity > 0:
                connection.execute("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?", (quantity, product["id"]))
                connection.execute("INSERT INTO sales (product_id, quantity, unit_price, source_text, sold_on) VALUES (?, ?, ?, ?, ?)", (product["id"], quantity, item.unit_price or product["selling_price"], source_text, date.today().isoformat()))
                applied.append(f"Recorded {quantity:g} {product['unit']} of {product['name']} sold.")
            elif item.action == "stock_in" and quantity > 0:
                connection.execute("UPDATE products SET stock = stock + ? WHERE id = ?", (quantity, product["id"]))
                applied.append(f"Added {quantity:g} {product['unit']} of {product['name']} to stock.")
            elif item.action == "stock_out" and quantity > 0:
                connection.execute("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?", (quantity, product["id"]))
                applied.append(f"Removed {quantity:g} {product['unit']} of {product['name']} from stock.")
            elif item.action == "low_stock":
                applied.append(f"Marked {product['name']} for stock attention.")
    return applied


def dashboard() -> dict[str, Any]:
    today = date.today().isoformat()
    with database() as connection:
        products = connection.execute("SELECT * FROM products ORDER BY id").fetchall()
        totals = connection.execute("SELECT COALESCE(SUM(quantity * COALESCE(unit_price, 0)), 0), COALESCE(SUM(quantity), 0) FROM sales WHERE sold_on = ?", (today,)).fetchone()
        inventory, alerts = [], []
        for product in products:
            sold = connection.execute("SELECT COALESCE(SUM(quantity), 0) FROM sales WHERE product_id = ? AND sold_on = ?", (product["id"], today)).fetchone()[0]
            average = product["average_daily_sales"]
            movement = round(((sold - average) / average) * 100) if average else 0
            if product["stock"] <= product["low_stock_threshold"]:
                status, status_class = "Low stock", "low"
                alerts.append({"kind": "critical", "title": f"{product['name']} may run out", "description": f"Estimated stockout in {max(1, round(product['stock'] / max(average, 0.1)))} days"})
            elif average < 2:
                status, status_class = "Slow moving", "slow"
                alerts.append({"kind": "caution", "title": f"{product['name']} is moving slowly", "description": "Consider a small offer to move older stock"})
            else:
                status, status_class = "Healthy", "good"
            inventory.append({"id": product["id"], "name": product["name"], "category": product["category"], "unit": product["unit"], "sold_today": sold, "stock": product["stock"], "movement_percent": movement, "status": status, "status_class": status_class})
        fast = max(inventory, key=lambda item: item["movement_percent"], default=None)
        if fast:
            alerts.append({"kind": "info", "title": "Good sales opportunity", "description": f"{fast['name']} is selling faster than usual"})
        for item in inventory:
            product = next(p for p in products if p["id"] == item["id"])
            if item["status_class"] == "low":
                quantity = max(10, round(product["average_daily_sales"] * 5))
                connection.execute("INSERT INTO recommendations (recommendation_type, product_id, title, description, suggested_quantity, status, created_at) SELECT 'reorder', ?, ?, ?, ?, 'pending', ? WHERE NOT EXISTS (SELECT 1 FROM recommendations WHERE product_id = ? AND recommendation_type = 'reorder' AND status = 'pending')", (item["id"], f"Reorder {item['name']}", f"Stock may run out soon. Suggested order: {quantity} {product['unit']}s.", quantity, datetime.utcnow().isoformat(), item["id"]))
            if item["status_class"] == "slow":
                connection.execute("INSERT INTO recommendations (recommendation_type, product_id, title, description, status, created_at) SELECT 'offer', ?, ?, ?, 'pending', ? WHERE NOT EXISTS (SELECT 1 FROM recommendations WHERE product_id = ? AND recommendation_type = 'offer' AND status = 'pending')", (item["id"], f"Create an offer for {item['name']}", "Try a buy-more-save-more offer to move older stock.", datetime.utcnow().isoformat(), item["id"]))
        recommendations = [dict(row) for row in connection.execute("SELECT * FROM recommendations WHERE status = 'pending' ORDER BY id DESC LIMIT 6")]
    low_stock = sum(item["status_class"] == "low" for item in inventory)
    return {"metrics": {"sales_today": round(totals[0], 2), "items_sold": round(totals[1]), "low_stock_alerts": low_stock, "shop_health": "Good" if low_stock <= 2 else "Needs attention"}, "inventory": inventory, "alerts": alerts[:4], "recommendations": recommendations, "updated_at": datetime.utcnow().isoformat()}


def ask(prompt: str) -> str:
    from google.genai import types

    response = gemini().models.generate_content(model=MODEL_NAME, contents=prompt, config=types.GenerateContentConfig(temperature=0.5))
    return response.text.strip()


app = FastAPI(title="Bazaar Ki Awaaz API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def startup() -> None:
    initialize_database()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "bazaar-ki-awaaz"}


@app.get("/api/dashboard")
def get_dashboard() -> dict[str, Any]:
    return dashboard()


@app.post("/api/updates/analyze")
def analyze_update(request: UpdateRequest) -> dict[str, Any]:
    parsed = extract(request.message)
    applied = [] if parsed.needs_clarification else apply_update(parsed, request.message)
    return {"extracted": parsed.model_dump(), "applied": applied, "dashboard": dashboard()}


@app.post("/api/offers")
def create_offer(request: OfferRequest) -> dict[str, str]:
    prompt = f"Create one short friendly WhatsApp promotion in {request.language} for {request.product}. Context: {request.context}. Do not invent a price or discount. Under 35 words. Return only the customer-facing message."
    return {"language": request.language, "message": ask(prompt)}


@app.post("/api/chat")
def chat(request: ChatRequest) -> dict[str, str]:
    prompt = f"You are Bazaar Ki Awaaz, a practical assistant for a small Indian shop. Use only this shop snapshot: {json.dumps(dashboard(), ensure_ascii=False)}. Answer concisely and do not claim actions were taken. Owner question: {request.question}"
    return {"answer": ask(prompt)}


@app.post("/api/recommendations/{recommendation_id}/approve")
def approve(recommendation_id: int) -> dict[str, Any]:
    with database() as connection:
        if not connection.execute("SELECT id FROM recommendations WHERE id = ?", (recommendation_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Recommendation not found")
        connection.execute("UPDATE recommendations SET status = 'approved' WHERE id = ?", (recommendation_id,))
    return {"status": "approved", "recommendation_id": recommendation_id}


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")


@app.get("/styles.css", include_in_schema=False)
def styles() -> FileResponse:
    return FileResponse(ROOT / "styles.css", media_type="text/css")


@app.get("/app.js", include_in_schema=False)
def javascript() -> FileResponse:
    return FileResponse(ROOT / "app.js", media_type="text/javascript")
