from __future__ import annotations

import csv
import io
from datetime import datetime
from typing import Any

from .database import get_connection
from .services import to_float


STOCK_COLUMNS = [
    "code",
    "name",
    "market",
    "sector",
    "price",
    "market_cap",
    "per",
    "pbr",
    "roe",
    "roa",
    "equity_ratio",
    "dividend_yield",
    "dividend_per_share",
    "payout_ratio",
    "sales",
    "operating_profit",
    "net_income",
    "eps",
    "operating_cash_flow",
    "free_cash_flow",
    "shareholder_benefit",
    "benefit_month",
]

NUMERIC_COLUMNS = {
    "price",
    "market_cap",
    "per",
    "pbr",
    "roe",
    "roa",
    "equity_ratio",
    "dividend_yield",
    "dividend_per_share",
    "payout_ratio",
    "sales",
    "operating_profit",
    "net_income",
    "eps",
    "operating_cash_flow",
    "free_cash_flow",
}

COLUMN_ALIASES = {
    "銘柄コード": "code",
    "コード": "code",
    "銘柄名": "name",
    "名称": "name",
    "市場区分": "market",
    "市場": "market",
    "業種": "sector",
    "現在株価": "price",
    "株価": "price",
    "時価総額": "market_cap",
    "自己資本比率": "equity_ratio",
    "配当利回り": "dividend_yield",
    "1株配当": "dividend_per_share",
    "配当性向": "payout_ratio",
    "売上高": "sales",
    "営業利益": "operating_profit",
    "純利益": "net_income",
    "営業cf": "operating_cash_flow",
    "営業CF": "operating_cash_flow",
    "fcf": "free_cash_flow",
    "FCF": "free_cash_flow",
    "優待有無": "shareholder_benefit",
    "権利月": "benefit_month",
}

REQUIRED_COLUMNS = {"code", "name"}

HOLDING_COLUMNS = [
    "code",
    "name",
    "shares",
    "average_price",
    "account_type",
    "buy_date",
    "holding_reason",
    "review_memo",
    "entry_price",
    "entry_dividend_yield",
    "entry_dividend_per_share",
    "entry_per",
    "entry_pbr",
    "entry_payout_ratio",
    "entry_equity_ratio",
    "entry_operating_profit",
    "entry_operating_cash_flow",
]

HOLDING_NUMERIC_COLUMNS = {
    "shares",
    "average_price",
    "entry_price",
    "entry_dividend_yield",
    "entry_dividend_per_share",
    "entry_per",
    "entry_pbr",
    "entry_payout_ratio",
    "entry_equity_ratio",
    "entry_operating_profit",
    "entry_operating_cash_flow",
}

HOLDING_REQUIRED_COLUMNS = {"code", "shares", "average_price"}

HOLDING_ALIASES = {
    "保有株数": "shares",
    "株数": "shares",
    "取得単価": "average_price",
    "平均取得単価": "average_price",
    "口座区分": "account_type",
    "口座": "account_type",
    "購入日": "buy_date",
    "取得日": "buy_date",
    "保有理由": "holding_reason",
    "買った理由": "holding_reason",
    "確認メモ": "review_memo",
    "見直しメモ": "review_memo",
    "購入時株価": "entry_price",
    "買付時株価": "entry_price",
    "購入時配当利回り": "entry_dividend_yield",
    "購入時1株配当": "entry_dividend_per_share",
    "購入時PER": "entry_per",
    "購入時PBR": "entry_pbr",
    "購入時配当性向": "entry_payout_ratio",
    "購入時自己資本比率": "entry_equity_ratio",
    "購入時営業利益": "entry_operating_profit",
    "購入時営業CF": "entry_operating_cash_flow",
}


def decode_csv(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp932"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    return content.decode("utf-8", errors="replace")


def canonical_column(name: str) -> str:
    stripped = (name or "").strip()
    lowered = stripped.lower()
    return COLUMN_ALIASES.get(stripped) or HOLDING_ALIASES.get(stripped) or COLUMN_ALIASES.get(lowered) or lowered


def parse_bool(value: Any) -> bool:
    if value is None:
        return False
    text = str(value).strip().lower()
    return text in {"1", "true", "yes", "y", "あり", "有", "有り", "○", "o"}


def clean_row(raw_row: dict[str, Any], row_number: int) -> tuple[dict[str, Any] | None, list[dict[str, Any]], list[dict[str, Any]]]:
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []
    cleaned: dict[str, Any] = {column: None for column in STOCK_COLUMNS}

    for original_key, value in raw_row.items():
        key = canonical_column(original_key)
        if key not in STOCK_COLUMNS:
            continue
        text_value = value.strip() if isinstance(value, str) else value
        if key in NUMERIC_COLUMNS:
            try:
                cleaned[key] = to_float(text_value)
            except (TypeError, ValueError):
                cleaned[key] = None
                warnings.append(
                    {
                        "row": row_number,
                        "field": key,
                        "message": f"{key} に数値として扱えない値があったため空欄として取り込みました。",
                    }
                )
        elif key == "shareholder_benefit":
            cleaned[key] = parse_bool(text_value)
        else:
            cleaned[key] = str(text_value).strip() if text_value is not None else None

    if not cleaned.get("code") or not cleaned.get("name"):
        errors.append({"row": row_number, "message": "code と name は必須です。"})
        return None, errors, warnings

    cleaned["code"] = str(cleaned["code"]).strip()
    cleaned["name"] = str(cleaned["name"]).strip()
    cleaned["shareholder_benefit"] = 1 if cleaned.get("shareholder_benefit") else 0
    return cleaned, errors, warnings


def import_stocks_from_csv(content: bytes) -> dict[str, Any]:
    text = decode_csv(content)
    reader = csv.DictReader(io.StringIO(text))
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []

    if not reader.fieldnames:
        return {
            "imported_count": 0,
            "updated_count": 0,
            "error_count": 1,
            "errors": [{"row": None, "message": "CSVヘッダーを読み取れませんでした。"}],
            "warnings": [],
        }

    canonical_headers = {canonical_column(name) for name in reader.fieldnames}
    missing = sorted(REQUIRED_COLUMNS - canonical_headers)
    if missing:
        return {
            "imported_count": 0,
            "updated_count": 0,
            "error_count": 1,
            "errors": [{"row": 1, "message": f"必須カラムが不足しています: {', '.join(missing)}"}],
            "warnings": [],
        }

    imported_count = 0
    updated_count = 0
    seen_codes: set[str] = set()

    placeholders = ", ".join("?" for _ in STOCK_COLUMNS)
    update_columns = [column for column in STOCK_COLUMNS if column != "code"]
    assignments = ", ".join(f"{column}=excluded.{column}" for column in update_columns)

    sql = f"""
        INSERT INTO stocks ({", ".join(STOCK_COLUMNS)}, created_at, updated_at)
        VALUES ({placeholders}, ?, ?)
        ON CONFLICT(code) DO UPDATE SET
            {assignments},
            updated_at=excluded.updated_at
    """

    with get_connection() as conn:
        for row_number, raw_row in enumerate(reader, start=2):
            cleaned, row_errors, row_warnings = clean_row(raw_row, row_number)
            errors.extend(row_errors)
            warnings.extend(row_warnings)
            if cleaned is None:
                continue

            code = cleaned["code"]
            if code in seen_codes:
                warnings.append(
                    {
                        "row": row_number,
                        "field": "code",
                        "message": f"{code} はCSV内で重複していたため、後の行で更新しました。",
                    }
                )
            seen_codes.add(code)

            exists = conn.execute("SELECT 1 FROM stocks WHERE code = ?", (code,)).fetchone()
            now = datetime.utcnow().isoformat(timespec="seconds")
            values = [cleaned[column] for column in STOCK_COLUMNS] + [now, now]
            conn.execute(sql, values)

            if exists:
                updated_count += 1
            else:
                imported_count += 1

    return {
        "imported_count": imported_count,
        "updated_count": updated_count,
        "error_count": len(errors),
        "errors": errors,
        "warnings": warnings,
    }


def clean_holding_row(
    raw_row: dict[str, Any],
    row_number: int,
) -> tuple[dict[str, Any] | None, list[dict[str, Any]], list[dict[str, Any]]]:
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []
    cleaned: dict[str, Any] = {column: None for column in HOLDING_COLUMNS}

    for original_key, value in raw_row.items():
        key = canonical_column(original_key)
        if key not in HOLDING_COLUMNS:
            continue
        text_value = value.strip() if isinstance(value, str) else value
        if key in HOLDING_NUMERIC_COLUMNS:
            try:
                cleaned[key] = to_float(text_value)
            except (TypeError, ValueError):
                cleaned[key] = None
                warnings.append(
                    {
                        "row": row_number,
                        "field": key,
                        "message": f"{key} に数値として扱えない値があったため空欄として取り込みました。",
                    }
                )
        else:
            cleaned[key] = str(text_value).strip() if text_value is not None else None

    missing = [column for column in sorted(HOLDING_REQUIRED_COLUMNS) if cleaned.get(column) in (None, "")]
    if missing:
        errors.append({"row": row_number, "message": f"必須カラムが不足しています: {', '.join(missing)}"})
        return None, errors, warnings

    cleaned["code"] = str(cleaned["code"]).strip()
    cleaned["name"] = str(cleaned.get("name") or cleaned["code"]).strip()
    cleaned["account_type"] = str(cleaned.get("account_type") or "特定").strip()
    cleaned["holding_reason"] = str(cleaned.get("holding_reason") or "").strip()
    cleaned["review_memo"] = str(cleaned.get("review_memo") or "").strip()
    return cleaned, errors, warnings


def import_holdings_from_csv(content: bytes) -> dict[str, Any]:
    text = decode_csv(content)
    reader = csv.DictReader(io.StringIO(text))
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []

    if not reader.fieldnames:
        return {
            "imported_count": 0,
            "updated_count": 0,
            "error_count": 1,
            "errors": [{"row": None, "message": "CSVヘッダーを読み取れませんでした。"}],
            "warnings": [],
        }

    canonical_headers = {canonical_column(name) for name in reader.fieldnames}
    missing = sorted(HOLDING_REQUIRED_COLUMNS - canonical_headers)
    if missing:
        return {
            "imported_count": 0,
            "updated_count": 0,
            "error_count": 1,
            "errors": [{"row": 1, "message": f"必須カラムが不足しています: {', '.join(missing)}"}],
            "warnings": [],
        }

    imported_count = 0
    updated_count = 0
    seen_keys: set[tuple[str, str]] = set()
    holding_insert_columns = [column for column in HOLDING_COLUMNS if column != "name"]
    placeholders = ", ".join("?" for _ in holding_insert_columns)
    assignments = ", ".join(
        f"{column}=excluded.{column}" for column in holding_insert_columns if column not in {"code", "account_type"}
    )
    sql = f"""
        INSERT INTO holdings ({", ".join(holding_insert_columns)}, created_at, updated_at)
        VALUES ({placeholders}, ?, ?)
        ON CONFLICT(code, account_type) DO UPDATE SET
            {assignments},
            updated_at=excluded.updated_at
    """

    with get_connection() as conn:
        for row_number, raw_row in enumerate(reader, start=2):
            cleaned, row_errors, row_warnings = clean_holding_row(raw_row, row_number)
            errors.extend(row_errors)
            warnings.extend(row_warnings)
            if cleaned is None:
                continue

            code = cleaned["code"]
            account_type = cleaned["account_type"]
            row_key = (code, account_type)
            if row_key in seen_keys:
                warnings.append(
                    {
                        "row": row_number,
                        "field": "code",
                        "message": f"{code} / {account_type} はCSV内で重複していたため、後の行で更新しました。",
                    }
                )
            seen_keys.add(row_key)

            stock = conn.execute("SELECT * FROM stocks WHERE code = ?", (code,)).fetchone()
            if stock is None:
                conn.execute(
                    """
                    INSERT INTO stocks (code, name, created_at, updated_at)
                    VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """,
                    (code, cleaned["name"]),
                )
                stock = conn.execute("SELECT * FROM stocks WHERE code = ?", (code,)).fetchone()

            snapshot_map = {
                "entry_price": "price",
                "entry_dividend_yield": "dividend_yield",
                "entry_dividend_per_share": "dividend_per_share",
                "entry_per": "per",
                "entry_pbr": "pbr",
                "entry_payout_ratio": "payout_ratio",
                "entry_equity_ratio": "equity_ratio",
                "entry_operating_profit": "operating_profit",
                "entry_operating_cash_flow": "operating_cash_flow",
            }
            for holding_key, stock_key in snapshot_map.items():
                if cleaned.get(holding_key) is None and stock is not None:
                    cleaned[holding_key] = stock[stock_key]
            if cleaned.get("entry_price") is None:
                cleaned["entry_price"] = cleaned["average_price"]

            exists = conn.execute(
                "SELECT 1 FROM holdings WHERE code = ? AND account_type = ?",
                (code, account_type),
            ).fetchone()
            now = datetime.utcnow().isoformat(timespec="seconds")
            values = [cleaned[column] for column in holding_insert_columns] + [now, now]
            conn.execute(sql, values)

            if exists:
                updated_count += 1
            else:
                imported_count += 1

    return {
        "imported_count": imported_count,
        "updated_count": updated_count,
        "error_count": len(errors),
        "errors": errors,
        "warnings": warnings,
    }
