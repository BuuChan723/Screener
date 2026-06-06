from __future__ import annotations

import sqlite3
import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent


def resolve_db_path() -> Path:
    configured_path = os.getenv("STOCKS_DB_PATH")
    if configured_path:
        path = Path(configured_path).expanduser()
        return path if path.is_absolute() else PROJECT_ROOT / path
    return PROJECT_ROOT / "screener.db"


DB_PATH = resolve_db_path()


SCHEMA = """
CREATE TABLE IF NOT EXISTS stocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    market TEXT,
    sector TEXT,
    price REAL,
    market_cap REAL,
    per REAL,
    pbr REAL,
    roe REAL,
    roa REAL,
    equity_ratio REAL,
    dividend_yield REAL,
    dividend_per_share REAL,
    payout_ratio REAL,
    sales REAL,
    operating_profit REAL,
    net_income REAL,
    eps REAL,
    operating_cash_flow REAL,
    free_cash_flow REAL,
    shareholder_benefit INTEGER NOT NULL DEFAULT 0,
    benefit_month TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS watchlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    memo TEXT NOT NULL DEFAULT '',
    target_buy_price REAL,
    target_sell_price REAL,
    account_type TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (code) REFERENCES stocks(code) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    max_purchase_amount REAL,
    min_dividend_yield REAL,
    max_dividend_yield REAL,
    min_market_cap REAL,
    min_equity_ratio REAL,
    max_payout_ratio REAL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS holdings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    shares REAL NOT NULL,
    average_price REAL NOT NULL,
    account_type TEXT NOT NULL DEFAULT '特定',
    buy_date TEXT,
    holding_reason TEXT NOT NULL DEFAULT '',
    review_memo TEXT NOT NULL DEFAULT '',
    entry_price REAL,
    entry_dividend_yield REAL,
    entry_dividend_per_share REAL,
    entry_per REAL,
    entry_pbr REAL,
    entry_payout_ratio REAL,
    entry_equity_ratio REAL,
    entry_operating_profit REAL,
    entry_operating_cash_flow REAL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(code, account_type),
    FOREIGN KEY (code) REFERENCES stocks(code) ON DELETE CASCADE
);
"""


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(SCHEMA)
