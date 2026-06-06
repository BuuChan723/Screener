from __future__ import annotations

from pydantic import BaseModel, Field


class WatchlistUpdate(BaseModel):
    is_favorite: bool | None = None
    memo: str | None = Field(default=None, max_length=5000)
    target_buy_price: float | None = None
    target_sell_price: float | None = None
    account_type: str | None = None


class HoldingUpdate(BaseModel):
    shares: float | None = Field(default=None, gt=0)
    average_price: float | None = Field(default=None, gt=0)
    account_type: str | None = Field(default=None, max_length=40)
    buy_date: str | None = Field(default=None, max_length=40)
    holding_reason: str | None = Field(default=None, max_length=5000)
    review_memo: str | None = Field(default=None, max_length=5000)
