import type { FilterState, Holding, HoldingListResponse, ImportResult, OptionsResponse, Stock, StockListResponse } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api";

function toQuery(filters: FilterState): string {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }
    params.set(key, String(value));
  });

  const query = params.toString();
  return query ? `?${query}` : "";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail ?? "APIリクエストに失敗しました。");
  }
  return response.json() as Promise<T>;
}

export function fetchStocks(filters: FilterState): Promise<StockListResponse> {
  return request<StockListResponse>(`/stocks${toQuery(filters)}`);
}

export function fetchStock(code: string): Promise<Stock> {
  return request<Stock>(`/stocks/${encodeURIComponent(code)}`);
}

export function fetchOptions(): Promise<OptionsResponse> {
  return request<OptionsResponse>("/options");
}

export function updateWatchlist(
  code: string,
  payload: Partial<Pick<Stock, "is_favorite" | "memo" | "target_buy_price" | "target_sell_price" | "account_type">>
): Promise<Stock> {
  return request<Stock>(`/stocks/${encodeURIComponent(code)}/watchlist`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export function importCsv(file: File): Promise<ImportResult> {
  const formData = new FormData();
  formData.append("file", file);
  return request<ImportResult>("/import", {
    method: "POST",
    body: formData
  });
}

export function fetchHoldings(q = ""): Promise<HoldingListResponse> {
  const query = q ? `?q=${encodeURIComponent(q)}` : "";
  return request<HoldingListResponse>(`/holdings${query}`);
}

export function updateHolding(
  id: number,
  payload: Partial<Pick<Holding, "shares" | "average_price" | "account_type" | "buy_date" | "holding_reason" | "review_memo">>
): Promise<Holding> {
  return request<Holding>(`/holdings/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export function importHoldingsCsv(file: File): Promise<ImportResult> {
  const formData = new FormData();
  formData.append("file", file);
  return request<ImportResult>("/holdings/import", {
    method: "POST",
    body: formData
  });
}
