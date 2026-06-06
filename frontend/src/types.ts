export type Stock = {
  id: number;
  code: string;
  name: string;
  market: string | null;
  sector: string | null;
  price: number | null;
  market_cap: number | null;
  per: number | null;
  pbr: number | null;
  roe: number | null;
  roa: number | null;
  equity_ratio: number | null;
  dividend_yield: number | null;
  dividend_per_share: number | null;
  payout_ratio: number | null;
  sales: number | null;
  operating_profit: number | null;
  net_income: number | null;
  eps: number | null;
  operating_cash_flow: number | null;
  free_cash_flow: number | null;
  shareholder_benefit: boolean;
  benefit_month: string | null;
  purchase_amount: number | null;
  annual_dividend: number | null;
  after_tax_dividend: number | null;
  nisa_dividend: number | null;
  labels: string[];
  is_favorite: boolean;
  memo: string;
  target_buy_price: number | null;
  target_sell_price: number | null;
  account_type: string | null;
  created_at: string;
  updated_at: string;
};

export type StockListResponse = {
  items: Stock[];
  total: number;
};

export type FilterState = {
  q?: string;
  market?: string;
  sector?: string;
  purchase_amount_min?: number;
  purchase_amount_max?: number;
  dividend_yield_min?: number;
  dividend_yield_max?: number;
  market_cap_min?: number;
  market_cap_max?: number;
  equity_ratio_min?: number;
  equity_ratio_max?: number;
  payout_ratio_min?: number;
  payout_ratio_max?: number;
  per_min?: number;
  per_max?: number;
  pbr_min?: number;
  pbr_max?: number;
  shareholder_benefit?: boolean;
  label?: string;
  favorite_only?: boolean;
  operating_cash_flow_min?: number;
  operating_profit_min?: number;
  eps_min?: number;
  sort?: string;
  order?: "asc" | "desc";
};

export type OptionsResponse = {
  markets: string[];
  sectors: string[];
  benefit_months: string[];
};

export type ImportIssue = {
  row: number | null;
  field?: string;
  message: string;
};

export type ImportResult = {
  imported_count: number;
  updated_count: number;
  error_count: number;
  errors: ImportIssue[];
  warnings: ImportIssue[];
};

export type Holding = {
  id: number;
  code: string;
  name: string;
  market: string | null;
  sector: string | null;
  shares: number;
  average_price: number;
  account_type: string;
  buy_date: string | null;
  holding_reason: string;
  review_memo: string;
  entry_price: number | null;
  entry_dividend_yield: number | null;
  entry_dividend_per_share: number | null;
  entry_per: number | null;
  entry_pbr: number | null;
  entry_payout_ratio: number | null;
  entry_equity_ratio: number | null;
  entry_operating_profit: number | null;
  entry_operating_cash_flow: number | null;
  current_price: number | null;
  current_dividend_yield: number | null;
  current_dividend_per_share: number | null;
  current_per: number | null;
  current_pbr: number | null;
  current_payout_ratio: number | null;
  current_equity_ratio: number | null;
  current_operating_profit: number | null;
  current_operating_cash_flow: number | null;
  current_free_cash_flow: number | null;
  acquisition_amount: number | null;
  market_value: number | null;
  unrealized_gain: number | null;
  unrealized_gain_rate: number | null;
  annual_dividend_current: number | null;
  annual_dividend_entry: number | null;
  after_tax_dividend_current: number | null;
  dividend_delta: number | null;
  labels: string[];
  stock_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type HoldingTotals = {
  acquisition_amount: number;
  market_value: number;
  unrealized_gain: number;
  annual_dividend_current: number;
  after_tax_dividend_current: number;
};

export type HoldingListResponse = {
  items: Holding[];
  total: number;
  totals: HoldingTotals;
};
