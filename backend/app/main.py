from __future__ import annotations

from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .csv_import import import_holdings_from_csv, import_stocks_from_csv
from .database import get_connection, init_db
from .schemas import HoldingUpdate, WatchlistUpdate
from .services import enrich_holding, enrich_stock, filter_stocks, safe_float


app = FastAPI(
    title="ぶー式 日本株スクリーニングツール API",
    description="投資判断の補助を目的とした日本株スクリーニングMVP APIです。",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


def select_stocks_sql() -> str:
    return """
        SELECT
            stocks.*,
            COALESCE(watchlist.is_favorite, 0) AS is_favorite,
            COALESCE(watchlist.memo, '') AS memo,
            watchlist.target_buy_price,
            watchlist.target_sell_price,
            watchlist.account_type
        FROM stocks
        LEFT JOIN watchlist ON watchlist.code = stocks.code
    """


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/import")
async def import_csv(file: UploadFile = File(...)) -> dict[str, object]:
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="CSVファイルを選択してください。")
    content = await file.read()
    result = import_stocks_from_csv(content)
    return result


@app.post("/api/holdings/import")
async def import_holdings_csv(file: UploadFile = File(...)) -> dict[str, object]:
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="CSVファイルを選択してください。")
    content = await file.read()
    result = import_holdings_from_csv(content)
    return result


@app.get("/api/options")
def get_options() -> dict[str, list[str]]:
    with get_connection() as conn:
        markets = [
            row["market"]
            for row in conn.execute(
                "SELECT DISTINCT market FROM stocks WHERE market IS NOT NULL AND market != '' ORDER BY market"
            ).fetchall()
        ]
        sectors = [
            row["sector"]
            for row in conn.execute(
                "SELECT DISTINCT sector FROM stocks WHERE sector IS NOT NULL AND sector != '' ORDER BY sector"
            ).fetchall()
        ]
        benefit_months = [
            row["benefit_month"]
            for row in conn.execute(
                "SELECT DISTINCT benefit_month FROM stocks WHERE benefit_month IS NOT NULL AND benefit_month != '' ORDER BY benefit_month"
            ).fetchall()
        ]
    return {"markets": markets, "sectors": sectors, "benefit_months": benefit_months}


def select_holdings_sql() -> str:
    return """
        SELECT
            holdings.id,
            holdings.code,
            stocks.name,
            stocks.market,
            stocks.sector,
            holdings.shares,
            holdings.average_price,
            holdings.account_type,
            holdings.buy_date,
            holdings.holding_reason,
            holdings.review_memo,
            holdings.entry_price,
            holdings.entry_dividend_yield,
            holdings.entry_dividend_per_share,
            holdings.entry_per,
            holdings.entry_pbr,
            holdings.entry_payout_ratio,
            holdings.entry_equity_ratio,
            holdings.entry_operating_profit,
            holdings.entry_operating_cash_flow,
            stocks.price AS current_price,
            stocks.dividend_yield AS current_dividend_yield,
            stocks.dividend_per_share AS current_dividend_per_share,
            stocks.per AS current_per,
            stocks.pbr AS current_pbr,
            stocks.payout_ratio AS current_payout_ratio,
            stocks.equity_ratio AS current_equity_ratio,
            stocks.operating_profit AS current_operating_profit,
            stocks.operating_cash_flow AS current_operating_cash_flow,
            stocks.free_cash_flow AS current_free_cash_flow,
            stocks.updated_at AS stock_updated_at,
            holdings.created_at,
            holdings.updated_at
        FROM holdings
        JOIN stocks ON stocks.code = holdings.code
    """


@app.get("/api/holdings")
def list_holdings(q: str | None = None) -> dict[str, object]:
    with get_connection() as conn:
        rows = conn.execute(f"{select_holdings_sql()} ORDER BY holdings.code, holdings.account_type").fetchall()
    items = [enrich_holding(row) for row in rows]
    query = (q or "").strip().lower()
    if query:
        items = [
            item
            for item in items
            if query in str(item.get("code", "")).lower() or query in str(item.get("name", "")).lower()
        ]
    totals = {
        "acquisition_amount": sum(item.get("acquisition_amount") or 0 for item in items),
        "market_value": sum(item.get("market_value") or 0 for item in items),
        "unrealized_gain": sum(item.get("unrealized_gain") or 0 for item in items),
        "annual_dividend_current": sum(item.get("annual_dividend_current") or 0 for item in items),
        "after_tax_dividend_current": sum(item.get("after_tax_dividend_current") or 0 for item in items),
    }
    return {"items": items, "total": len(items), "totals": totals}


@app.patch("/api/holdings/{holding_id}")
def update_holding(holding_id: int, payload: HoldingUpdate) -> dict[str, object]:
    values = payload.dict(exclude_unset=True)
    if not values:
        raise HTTPException(status_code=400, detail="更新内容がありません。")

    allowed = {
        "shares",
        "average_price",
        "account_type",
        "buy_date",
        "holding_reason",
        "review_memo",
    }
    assignments = ", ".join(f"{key}=?" for key in values if key in allowed)
    params = [values[key] for key in values if key in allowed]
    if not assignments:
        raise HTTPException(status_code=400, detail="更新できる項目がありません。")

    with get_connection() as conn:
        exists = conn.execute("SELECT 1 FROM holdings WHERE id = ?", (holding_id,)).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="保有銘柄が見つかりません。")
        conn.execute(
            f"UPDATE holdings SET {assignments}, updated_at=CURRENT_TIMESTAMP WHERE id=?",
            [*params, holding_id],
        )
        row = conn.execute(f"{select_holdings_sql()} WHERE holdings.id = ?", (holding_id,)).fetchone()
    return enrich_holding(row)


@app.get("/api/stocks")
def list_stocks(
    q: str | None = None,
    market: str | None = None,
    sector: str | None = None,
    price_min: float | None = None,
    price_max: float | None = None,
    purchase_amount_min: float | None = None,
    purchase_amount_max: float | None = None,
    market_cap_min: float | None = None,
    market_cap_max: float | None = None,
    dividend_yield_min: float | None = None,
    dividend_yield_max: float | None = None,
    dividend_per_share_min: float | None = None,
    dividend_per_share_max: float | None = None,
    annual_dividend_min: float | None = None,
    annual_dividend_max: float | None = None,
    payout_ratio_min: float | None = None,
    payout_ratio_max: float | None = None,
    equity_ratio_min: float | None = None,
    equity_ratio_max: float | None = None,
    roe_min: float | None = None,
    roe_max: float | None = None,
    roa_min: float | None = None,
    roa_max: float | None = None,
    operating_cash_flow_min: float | None = None,
    operating_cash_flow_max: float | None = None,
    free_cash_flow_min: float | None = None,
    free_cash_flow_max: float | None = None,
    operating_profit_min: float | None = None,
    operating_profit_max: float | None = None,
    eps_min: float | None = None,
    eps_max: float | None = None,
    per_min: float | None = None,
    per_max: float | None = None,
    pbr_min: float | None = None,
    pbr_max: float | None = None,
    shareholder_benefit: bool | None = None,
    benefit_month: str | None = None,
    label: str | None = None,
    favorite_only: bool = False,
    sort: str = "code",
    order: Literal["asc", "desc"] = "asc",
) -> dict[str, object]:
    filters = {
        "q": q,
        "market": market,
        "sector": sector,
        "price_min": price_min,
        "price_max": price_max,
        "purchase_amount_min": purchase_amount_min,
        "purchase_amount_max": purchase_amount_max,
        "market_cap_min": market_cap_min,
        "market_cap_max": market_cap_max,
        "dividend_yield_min": dividend_yield_min,
        "dividend_yield_max": dividend_yield_max,
        "dividend_per_share_min": dividend_per_share_min,
        "dividend_per_share_max": dividend_per_share_max,
        "annual_dividend_min": annual_dividend_min,
        "annual_dividend_max": annual_dividend_max,
        "payout_ratio_min": payout_ratio_min,
        "payout_ratio_max": payout_ratio_max,
        "equity_ratio_min": equity_ratio_min,
        "equity_ratio_max": equity_ratio_max,
        "roe_min": roe_min,
        "roe_max": roe_max,
        "roa_min": roa_min,
        "roa_max": roa_max,
        "operating_cash_flow_min": operating_cash_flow_min,
        "operating_cash_flow_max": operating_cash_flow_max,
        "free_cash_flow_min": free_cash_flow_min,
        "free_cash_flow_max": free_cash_flow_max,
        "operating_profit_min": operating_profit_min,
        "operating_profit_max": operating_profit_max,
        "eps_min": eps_min,
        "eps_max": eps_max,
        "per_min": per_min,
        "per_max": per_max,
        "pbr_min": pbr_min,
        "pbr_max": pbr_max,
        "shareholder_benefit": shareholder_benefit,
        "benefit_month": benefit_month,
        "label": label,
        "favorite_only": favorite_only,
    }

    with get_connection() as conn:
        rows = conn.execute(select_stocks_sql()).fetchall()

    items = [enrich_stock(row) for row in rows]
    filtered = filter_stocks(items, filters)
    allowed_sort_keys = {
        "code",
        "name",
        "market",
        "sector",
        "price",
        "purchase_amount",
        "dividend_yield",
        "annual_dividend",
        "after_tax_dividend",
        "market_cap",
        "equity_ratio",
        "payout_ratio",
        "per",
        "pbr",
    }
    sort_key = sort if sort in allowed_sort_keys else "code"
    reverse = order == "desc"
    filtered.sort(
        key=lambda item: (
            safe_float(item.get(sort_key)) is None,
            safe_float(item.get(sort_key)) if safe_float(item.get(sort_key)) is not None else str(item.get(sort_key) or ""),
        ),
        reverse=reverse,
    )

    return {"items": filtered, "total": len(filtered)}


@app.get("/api/stocks/{code}")
def get_stock(code: str) -> dict[str, object]:
    with get_connection() as conn:
        row = conn.execute(f"{select_stocks_sql()} WHERE stocks.code = ?", (code,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="銘柄が見つかりません。")
    return enrich_stock(row)


@app.patch("/api/stocks/{code}/watchlist")
def update_watchlist(code: str, payload: WatchlistUpdate) -> dict[str, object]:
    values = payload.dict(exclude_unset=True)

    with get_connection() as conn:
        stock_exists = conn.execute("SELECT 1 FROM stocks WHERE code = ?", (code,)).fetchone()
        if stock_exists is None:
            raise HTTPException(status_code=404, detail="銘柄が見つかりません。")

        current = conn.execute("SELECT * FROM watchlist WHERE code = ?", (code,)).fetchone()
        next_values = {
            "is_favorite": bool(current["is_favorite"]) if current else False,
            "memo": current["memo"] if current else "",
            "target_buy_price": current["target_buy_price"] if current else None,
            "target_sell_price": current["target_sell_price"] if current else None,
            "account_type": current["account_type"] if current else None,
        }
        next_values.update(values)

        conn.execute(
            """
            INSERT INTO watchlist (
                code, is_favorite, memo, target_buy_price, target_sell_price, account_type, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT(code) DO UPDATE SET
                is_favorite=excluded.is_favorite,
                memo=excluded.memo,
                target_buy_price=excluded.target_buy_price,
                target_sell_price=excluded.target_sell_price,
                account_type=excluded.account_type,
                updated_at=CURRENT_TIMESTAMP
            """,
            (
                code,
                1 if next_values.get("is_favorite") else 0,
                next_values.get("memo") or "",
                next_values.get("target_buy_price"),
                next_values.get("target_sell_price"),
                next_values.get("account_type"),
            ),
        )

    return get_stock(code)


frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
