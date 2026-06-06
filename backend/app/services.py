from __future__ import annotations

from typing import Any


DIVIDEND_TAX_RATE = 0.20315


def to_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "")
    if text in {"", "-", "N/A", "NA", "null", "None"}:
        return None
    return float(text)


def safe_float(value: Any) -> float | None:
    try:
        return to_float(value)
    except (TypeError, ValueError):
        return None


def is_positive(value: Any) -> bool:
    number = safe_float(value)
    return number is not None and number > 0


def gte(value: Any, threshold: float) -> bool:
    number = safe_float(value)
    return number is not None and number >= threshold


def lte(value: Any, threshold: float) -> bool:
    number = safe_float(value)
    return number is not None and number <= threshold


def between(value: Any, minimum: float, maximum: float) -> bool:
    number = safe_float(value)
    return number is not None and minimum <= number <= maximum


def calculate_fields(stock: dict[str, Any]) -> dict[str, float | None]:
    price = safe_float(stock.get("price"))
    dividend_per_share = safe_float(stock.get("dividend_per_share"))

    purchase_amount = price * 100 if price is not None else None
    annual_dividend = dividend_per_share * 100 if dividend_per_share is not None else None
    after_tax_dividend = (
        annual_dividend * (1 - DIVIDEND_TAX_RATE) if annual_dividend is not None else None
    )

    return {
        "purchase_amount": purchase_amount,
        "annual_dividend": annual_dividend,
        "after_tax_dividend": after_tax_dividend,
        "nisa_dividend": annual_dividend,
    }


def is_nisa_account(account_type: Any) -> bool:
    text = str(account_type or "").lower()
    return "nisa" in text or "ニーサ" in text


def calculate_holding_fields(holding: dict[str, Any]) -> dict[str, float | None]:
    shares = safe_float(holding.get("shares"))
    average_price = safe_float(holding.get("average_price"))
    current_price = safe_float(holding.get("current_price"))
    dividend_per_share = safe_float(holding.get("current_dividend_per_share"))
    entry_dividend_per_share = safe_float(holding.get("entry_dividend_per_share"))

    acquisition_amount = shares * average_price if shares is not None and average_price is not None else None
    market_value = shares * current_price if shares is not None and current_price is not None else None
    unrealized_gain = (
        market_value - acquisition_amount if market_value is not None and acquisition_amount is not None else None
    )
    unrealized_gain_rate = (
        unrealized_gain / acquisition_amount * 100
        if unrealized_gain is not None and acquisition_amount not in (None, 0)
        else None
    )
    annual_dividend_current = shares * dividend_per_share if shares is not None and dividend_per_share is not None else None
    annual_dividend_entry = (
        shares * entry_dividend_per_share if shares is not None and entry_dividend_per_share is not None else None
    )
    after_tax_dividend_current = (
        annual_dividend_current
        if is_nisa_account(holding.get("account_type"))
        else annual_dividend_current * (1 - DIVIDEND_TAX_RATE)
        if annual_dividend_current is not None
        else None
    )
    dividend_delta = (
        annual_dividend_current - annual_dividend_entry
        if annual_dividend_current is not None and annual_dividend_entry is not None
        else None
    )

    return {
        "acquisition_amount": acquisition_amount,
        "market_value": market_value,
        "unrealized_gain": unrealized_gain,
        "unrealized_gain_rate": unrealized_gain_rate,
        "annual_dividend_current": annual_dividend_current,
        "annual_dividend_entry": annual_dividend_entry,
        "after_tax_dividend_current": after_tax_dividend_current,
        "dividend_delta": dividend_delta,
    }


def evaluate_holding_labels(holding: dict[str, Any]) -> list[str]:
    calculated = calculate_holding_fields(holding)
    labels: list[str] = []
    current_yield = safe_float(holding.get("current_dividend_yield"))
    entry_yield = safe_float(holding.get("entry_dividend_yield"))
    current_per = safe_float(holding.get("current_per"))
    entry_per = safe_float(holding.get("entry_per"))
    current_payout = safe_float(holding.get("current_payout_ratio"))
    current_operating_profit = safe_float(holding.get("current_operating_profit"))
    current_operating_cf = safe_float(holding.get("current_operating_cash_flow"))
    current_fcf = safe_float(holding.get("current_free_cash_flow"))
    gain_rate = safe_float(calculated.get("unrealized_gain_rate"))
    dividend_delta = safe_float(calculated.get("dividend_delta"))

    if not str(holding.get("holding_reason") or "").strip():
        labels.append("保有理由メモ未入力")

    if (
        gte(current_payout, 70)
        or (current_operating_profit is not None and current_operating_profit < 0)
        or (current_operating_cf is not None and current_operating_cf < 0)
    ):
        labels.append("決算確認")

    if (
        gte(current_payout, 80)
        or gte(current_yield, 5.5)
        or (current_fcf is not None and current_fcf < 0)
        or (dividend_delta is not None and dividend_delta < 0)
    ):
        labels.append("配当リスク確認")

    if entry_yield is not None and current_yield is not None and current_yield <= entry_yield - 1:
        labels.append("利回り変化確認")

    if entry_per not in (None, 0) and current_per is not None and current_per >= entry_per * 1.5:
        labels.append("割高感確認")

    if gain_rate is not None and gain_rate >= 25:
        labels.append("利益確定メモ確認")
    elif gain_rate is not None and gain_rate <= -15:
        labels.append("含み損要因確認")

    if not labels:
        labels.append("定期点検")

    return labels


def evaluate_labels(stock: dict[str, Any]) -> list[str]:
    calculated = calculate_fields(stock)
    purchase_amount = calculated["purchase_amount"]

    buy_conditions = [
        between(stock.get("dividend_yield"), 3.0, 4.5),
        gte(stock.get("market_cap"), 500),
        gte(stock.get("equity_ratio"), 40),
        lte(stock.get("payout_ratio"), 50),
        is_positive(stock.get("operating_cash_flow")),
        purchase_amount is not None and purchase_amount <= 500_000,
    ]

    labels: list[str] = []

    if all(buy_conditions):
        labels.append("買い候補")

    if (
        gte(stock.get("dividend_yield"), 5.5)
        or gte(stock.get("payout_ratio"), 80)
        or (safe_float(stock.get("operating_profit")) is not None and safe_float(stock.get("operating_profit")) < 0)
        or (safe_float(stock.get("operating_cash_flow")) is not None and safe_float(stock.get("operating_cash_flow")) < 0)
        or (safe_float(stock.get("free_cash_flow")) is not None and safe_float(stock.get("free_cash_flow")) < 0)
    ):
        labels.append("高配当罠注意")

    if (
        gte(stock.get("payout_ratio"), 70)
        or (safe_float(stock.get("operating_profit")) is not None and safe_float(stock.get("operating_profit")) < 0)
        or (safe_float(stock.get("net_income")) is not None and safe_float(stock.get("net_income")) < 0)
        or (safe_float(stock.get("eps")) is not None and safe_float(stock.get("eps")) < 0)
        or (safe_float(stock.get("operating_cash_flow")) is not None and safe_float(stock.get("operating_cash_flow")) < 0)
    ):
        labels.append("決算確認必須")

    if (
        gte(stock.get("market_cap"), 1000)
        and gte(stock.get("equity_ratio"), 40)
        and gte(stock.get("dividend_yield"), 2.5)
        and lte(stock.get("payout_ratio"), 60)
        and is_positive(stock.get("operating_profit"))
        and is_positive(stock.get("operating_cash_flow"))
        and purchase_amount is not None
        and purchase_amount <= 800_000
    ):
        labels.append("NISA候補")

    if (
        bool(stock.get("shareholder_benefit"))
        and gte(stock.get("dividend_yield"), 2.0)
        and is_positive(stock.get("operating_profit"))
        and purchase_amount is not None
        and purchase_amount <= 500_000
    ):
        labels.append("優待目的ならあり")

    if "買い候補" not in labels and "高配当罠注意" not in labels and sum(buy_conditions) >= 3:
        labels.append("監視候補")

    if not labels:
        labels.append("監視候補")

    return labels


def enrich_stock(row: Any) -> dict[str, Any]:
    stock = dict(row)
    stock["shareholder_benefit"] = bool(stock.get("shareholder_benefit"))
    stock["is_favorite"] = bool(stock.get("is_favorite") or 0)
    stock["memo"] = stock.get("memo") or ""
    stock.update(calculate_fields(stock))
    stock["labels"] = evaluate_labels(stock)
    return stock


def enrich_holding(row: Any) -> dict[str, Any]:
    holding = dict(row)
    holding["shares"] = safe_float(holding.get("shares"))
    holding["average_price"] = safe_float(holding.get("average_price"))
    holding["holding_reason"] = holding.get("holding_reason") or ""
    holding["review_memo"] = holding.get("review_memo") or ""
    holding.update(calculate_holding_fields(holding))
    holding["labels"] = evaluate_holding_labels(holding)
    return holding


def value_matches_range(item: dict[str, Any], key: str, minimum: float | None, maximum: float | None) -> bool:
    value = safe_float(item.get(key))
    if minimum is not None and (value is None or value < minimum):
        return False
    if maximum is not None and (value is None or value > maximum):
        return False
    return True


def filter_stocks(items: list[dict[str, Any]], filters: dict[str, Any]) -> list[dict[str, Any]]:
    filtered: list[dict[str, Any]] = []
    q = (filters.get("q") or "").strip().lower()

    range_pairs = {
        "price": ("price_min", "price_max"),
        "purchase_amount": ("purchase_amount_min", "purchase_amount_max"),
        "market_cap": ("market_cap_min", "market_cap_max"),
        "dividend_yield": ("dividend_yield_min", "dividend_yield_max"),
        "dividend_per_share": ("dividend_per_share_min", "dividend_per_share_max"),
        "annual_dividend": ("annual_dividend_min", "annual_dividend_max"),
        "payout_ratio": ("payout_ratio_min", "payout_ratio_max"),
        "equity_ratio": ("equity_ratio_min", "equity_ratio_max"),
        "roe": ("roe_min", "roe_max"),
        "roa": ("roa_min", "roa_max"),
        "operating_cash_flow": ("operating_cash_flow_min", "operating_cash_flow_max"),
        "free_cash_flow": ("free_cash_flow_min", "free_cash_flow_max"),
        "operating_profit": ("operating_profit_min", "operating_profit_max"),
        "eps": ("eps_min", "eps_max"),
        "per": ("per_min", "per_max"),
        "pbr": ("pbr_min", "pbr_max"),
    }

    for item in items:
        if q and q not in str(item.get("code", "")).lower() and q not in str(item.get("name", "")).lower():
            continue
        if filters.get("market") and item.get("market") != filters["market"]:
            continue
        if filters.get("sector") and item.get("sector") != filters["sector"]:
            continue
        if filters.get("benefit_month") and item.get("benefit_month") != filters["benefit_month"]:
            continue
        if filters.get("favorite_only") and not item.get("is_favorite"):
            continue
        if filters.get("label") and filters["label"] not in item.get("labels", []):
            continue
        if filters.get("shareholder_benefit") is not None and item.get("shareholder_benefit") != filters["shareholder_benefit"]:
            continue

        if any(
            not value_matches_range(item, value_key, filters.get(min_key), filters.get(max_key))
            for value_key, (min_key, max_key) in range_pairs.items()
        ):
            continue

        filtered.append(item)

    return filtered
