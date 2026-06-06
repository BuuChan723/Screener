import { Dispatch, FormEvent, ReactNode, SetStateAction, useCallback, useEffect, useMemo, useState } from "react";
import { fetchOptions, fetchStock, fetchStocks, importCsv, importHoldingsCsv, updateWatchlist } from "./api";
import HoldingsPage from "./HoldingsPage";
import type { FilterState, ImportResult, OptionsResponse, Stock } from "./types";
import { formatNumber, formatOku, formatPercent, formatYen, labelClass } from "./utils";

const LABELS = ["買い候補", "監視候補", "高配当罠注意", "決算確認必須", "NISA候補", "優待目的ならあり"];

const PRESETS: Record<string, FilterState> = {
  "高配当安定株": {
    market: "プライム",
    market_cap_min: 500,
    dividend_yield_min: 3,
    dividend_yield_max: 4.5,
    payout_ratio_max: 50,
    equity_ratio_min: 40,
    per_max: 15,
    operating_cash_flow_min: 0,
    purchase_amount_max: 500000
  },
  "NISA長期候補": {
    market: "プライム",
    market_cap_min: 1000,
    dividend_yield_min: 2.5,
    equity_ratio_min: 40,
    operating_profit_min: 0,
    eps_min: 0,
    payout_ratio_max: 60,
    purchase_amount_max: 800000
  },
  "優待＋配当候補": {
    shareholder_benefit: true,
    dividend_yield_min: 2,
    market_cap_min: 300,
    operating_profit_min: 0,
    equity_ratio_min: 30,
    purchase_amount_max: 500000
  },
  "高配当罠チェック": {
    label: "高配当罠注意"
  }
};

const SORT_COLUMNS = [
  ["code", "コード"],
  ["name", "銘柄名"],
  ["price", "株価"],
  ["purchase_amount", "100株"],
  ["dividend_yield", "利回り"],
  ["market_cap", "時価総額"],
  ["equity_ratio", "自己資本"],
  ["payout_ratio", "配当性向"],
  ["per", "PER"],
  ["pbr", "PBR"]
] as const;

function usePathname() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return pathname;
}

function navigate(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function App() {
  const pathname = usePathname();
  const detailMatch = pathname.match(/^\/stocks\/([^/]+)$/);

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#172026]">
      <Header pathname={pathname} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
        {detailMatch ? (
          <StockDetail code={decodeURIComponent(detailMatch[1])} />
        ) : pathname === "/holdings" ? (
          <HoldingsPage />
        ) : pathname === "/import" ? (
          <ImportPage />
        ) : (
          <Dashboard />
        )}
      </main>
    </div>
  );
}

function Header({ pathname }: { pathname: string }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Boo Stock Note</p>
          <h1 className="mt-1 text-2xl font-bold text-stone-950">ぶー式 日本株 保有チェックノート</h1>
          <p className="mt-1 text-sm text-stone-600">保有理由と最新データを比べ、次に確認することを整理する補助ツールです。</p>
        </div>
        <nav className="flex gap-2">
          <NavButton active={pathname === "/"} onClick={() => navigate("/")}>
            一覧
          </NavButton>
          <NavButton active={pathname === "/holdings"} onClick={() => navigate("/holdings")}>
            保有チェック
          </NavButton>
          <NavButton active={pathname === "/import"} onClick={() => navigate("/import")}>
            CSV取込
          </NavButton>
        </nav>
      </div>
    </header>
  );
}

function NavButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
        active ? "bg-teal-700 text-white" : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
      }`}
    >
      {children}
    </button>
  );
}

function Dashboard() {
  const [filters, setFilters] = useState<FilterState>({ sort: "code", order: "asc" });
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [options, setOptions] = useState<OptionsResponse>({ markets: [], sectors: [], benefit_months: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStocks = useCallback(
    async (nextFilters = filters) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetchStocks(nextFilters);
        setStocks(response.items);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "銘柄一覧を取得できませんでした。");
      } finally {
        setLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    fetchOptions().then(setOptions).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

  const stats = useMemo(() => {
    const favoriteCount = stocks.filter((stock) => stock.is_favorite).length;
    const cautionCount = stocks.filter((stock) => stock.labels.includes("高配当罠注意")).length;
    return { favoriteCount, cautionCount };
  }, [stocks]);

  function setSort(key: string) {
    setFilters((current) => ({
      ...current,
      sort: key,
      order: current.sort === key && current.order === "asc" ? "desc" : "asc"
    }));
  }

  async function replaceStock(updated: Stock) {
    setStocks((current) => current.map((stock) => (stock.code === updated.code ? updated : stock)));
    if (filters.favorite_only && !updated.is_favorite) {
      await loadStocks();
    }
  }

  return (
    <>
      <section className="grid gap-3 md:grid-cols-3">
        <Stat label="表示銘柄" value={`${stocks.length}件`} />
        <Stat label="お気に入り" value={`${stats.favoriteCount}件`} />
        <Stat label="注意ラベル" value={`${stats.cautionCount}件`} />
      </section>

      <FilterPanel filters={filters} setFilters={setFilters} options={options} />

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <section className="flex items-center justify-between gap-3">
        <div className="text-sm text-stone-600">{loading ? "読み込み中..." : `${stocks.length}件を表示中`}</div>
        <button
          type="button"
          onClick={() => loadStocks()}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          再読込
        </button>
      </section>

      <StockTable stocks={stocks} filters={filters} onSort={setSort} onStockChange={replaceStock} />
      <StockCards stocks={stocks} onStockChange={replaceStock} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="text-sm text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-stone-950">{value}</div>
    </div>
  );
}

function FilterPanel({
  filters,
  setFilters,
  options
}: {
  filters: FilterState;
  setFilters: Dispatch<SetStateAction<FilterState>>;
  options: OptionsResponse;
}) {
  const setText = (key: keyof FilterState, value: string) => {
    setFilters((current) => ({ ...current, [key]: value || undefined }));
  };
  const setNumber = (key: keyof FilterState, value: string) => {
    setFilters((current) => ({ ...current, [key]: value === "" ? undefined : Number(value) }));
  };

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextInput label="コード・銘柄名" value={filters.q ?? ""} onChange={(value) => setText("q", value)} />
          <SelectInput label="市場区分" value={filters.market ?? ""} onChange={(value) => setText("market", value)} options={options.markets} />
          <SelectInput label="業種" value={filters.sector ?? ""} onChange={(value) => setText("sector", value)} options={options.sectors} />
          <SelectInput label="判定ラベル" value={filters.label ?? ""} onChange={(value) => setText("label", value)} options={LABELS} />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-stone-700">
          <input
            type="checkbox"
            checked={Boolean(filters.favorite_only)}
            onChange={(event) => setFilters((current) => ({ ...current, favorite_only: event.target.checked || undefined }))}
            className="h-4 w-4 rounded border-stone-300 text-teal-700"
          />
          お気に入りのみ
        </label>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RangeInput
          label="100株購入額"
          minValue={filters.purchase_amount_min}
          maxValue={filters.purchase_amount_max}
          onMinChange={(value) => setNumber("purchase_amount_min", value)}
          onMaxChange={(value) => setNumber("purchase_amount_max", value)}
        />
        <RangeInput
          label="配当利回り"
          minValue={filters.dividend_yield_min}
          maxValue={filters.dividend_yield_max}
          onMinChange={(value) => setNumber("dividend_yield_min", value)}
          onMaxChange={(value) => setNumber("dividend_yield_max", value)}
        />
        <RangeInput
          label="時価総額"
          minValue={filters.market_cap_min}
          maxValue={filters.market_cap_max}
          onMinChange={(value) => setNumber("market_cap_min", value)}
          onMaxChange={(value) => setNumber("market_cap_max", value)}
        />
        <RangeInput
          label="自己資本比率"
          minValue={filters.equity_ratio_min}
          maxValue={filters.equity_ratio_max}
          onMinChange={(value) => setNumber("equity_ratio_min", value)}
          onMaxChange={(value) => setNumber("equity_ratio_max", value)}
        />
        <RangeInput
          label="配当性向"
          minValue={filters.payout_ratio_min}
          maxValue={filters.payout_ratio_max}
          onMinChange={(value) => setNumber("payout_ratio_min", value)}
          onMaxChange={(value) => setNumber("payout_ratio_max", value)}
        />
        <RangeInput
          label="PER"
          minValue={filters.per_min}
          maxValue={filters.per_max}
          onMinChange={(value) => setNumber("per_min", value)}
          onMaxChange={(value) => setNumber("per_max", value)}
        />
        <RangeInput
          label="PBR"
          minValue={filters.pbr_min}
          maxValue={filters.pbr_max}
          onMinChange={(value) => setNumber("pbr_min", value)}
          onMaxChange={(value) => setNumber("pbr_max", value)}
        />
        <label className="flex flex-col gap-1 text-sm font-semibold text-stone-700">
          優待有無
          <select
            value={filters.shareholder_benefit === undefined ? "" : String(filters.shareholder_benefit)}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                shareholder_benefit: event.target.value === "" ? undefined : event.target.value === "true"
              }))
            }
            className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-stone-900"
          >
            <option value="">指定なし</option>
            <option value="true">あり</option>
            <option value="false">なし</option>
          </select>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(PRESETS).map(([name, preset]) => (
          <button
            key={name}
            type="button"
            onClick={() => setFilters({ ...preset, sort: "code", order: "asc" })}
            className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFilters({ sort: "code", order: "asc" })}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          条件クリア
        </button>
      </div>
    </section>
  );
}

function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-stone-700">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-stone-900"
      />
    </label>
  );
}

function SelectInput({
  label,
  value,
  onChange,
  options
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-stone-700">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-stone-900">
        <option value="">指定なし</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function RangeInput({
  label,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange
}: {
  label: string;
  minValue?: number;
  maxValue?: number;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-semibold text-stone-700">{label}</legend>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <input
          type="number"
          value={minValue ?? ""}
          onChange={(event) => onMinChange(event.target.value)}
          placeholder="下限"
          className="h-10 min-w-0 rounded-lg border border-stone-300 bg-white px-3 text-stone-900"
        />
        <span className="text-stone-400">-</span>
        <input
          type="number"
          value={maxValue ?? ""}
          onChange={(event) => onMaxChange(event.target.value)}
          placeholder="上限"
          className="h-10 min-w-0 rounded-lg border border-stone-300 bg-white px-3 text-stone-900"
        />
      </div>
    </fieldset>
  );
}

function StockTable({
  stocks,
  filters,
  onSort,
  onStockChange
}: {
  stocks: Stock[];
  filters: FilterState;
  onSort: (key: string) => void;
  onStockChange: (stock: Stock) => void;
}) {
  if (stocks.length === 0) {
    return <EmptyState />;
  }

  return (
    <section className="hidden md:block">
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="min-w-[1720px] border-collapse text-left text-sm">
          <thead className="bg-stone-100 text-xs font-bold uppercase text-stone-600">
            <tr>
              <th className="px-3 py-3">★</th>
              {SORT_COLUMNS.map(([key, label]) => (
                <th key={key} className="px-3 py-3">
                  <button type="button" onClick={() => onSort(key)} className="font-bold hover:text-teal-800">
                    {label}
                    {filters.sort === key ? (filters.order === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
              <th className="px-3 py-3">1株配当</th>
              <th className="px-3 py-3">年間配当</th>
              <th className="px-3 py-3">税引後</th>
              <th className="px-3 py-3">NISA配当</th>
              <th className="px-3 py-3">営業利益</th>
              <th className="px-3 py-3">営業CF</th>
              <th className="px-3 py-3">FCF</th>
              <th className="px-3 py-3">優待</th>
              <th className="px-3 py-3">判定</th>
              <th className="px-3 py-3">メモ</th>
              <th className="px-3 py-3">詳細</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {stocks.map((stock) => (
              <tr key={stock.code} className="align-top hover:bg-stone-50">
                <td className="px-3 py-3">
                  <FavoriteButton stock={stock} onStockChange={onStockChange} />
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-semibold text-stone-950">{stock.code}</td>
                <td className="min-w-52 px-3 py-3 font-semibold text-stone-950">{stock.name}</td>
                <td className="whitespace-nowrap px-3 py-3">{stock.market ?? "-"}</td>
                <td className="whitespace-nowrap px-3 py-3">{stock.sector ?? "-"}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.price)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.purchase_amount)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatPercent(stock.dividend_yield)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatOku(stock.market_cap)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatPercent(stock.equity_ratio)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatPercent(stock.payout_ratio)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(stock.per, 2)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(stock.pbr, 2)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.dividend_per_share)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.annual_dividend)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.after_tax_dividend)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(stock.nisa_dividend)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(stock.operating_profit)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(stock.operating_cash_flow)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(stock.free_cash_flow)}</td>
                <td className="whitespace-nowrap px-3 py-3">{stock.shareholder_benefit ? "あり" : "なし"}</td>
                <td className="min-w-48 px-3 py-3">
                  <LabelList labels={stock.labels} />
                </td>
                <td className="min-w-64 px-3 py-3">
                  <MemoEditor stock={stock} onStockChange={onStockChange} compact />
                </td>
                <td className="px-3 py-3">
                  <button type="button" onClick={() => navigate(`/stocks/${encodeURIComponent(stock.code)}`)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-100">
                    詳細
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StockCards({ stocks, onStockChange }: { stocks: Stock[]; onStockChange: (stock: Stock) => void }) {
  if (stocks.length === 0) {
    return <div className="md:hidden"><EmptyState /></div>;
  }

  return (
    <section className="grid gap-3 md:hidden">
      {stocks.map((stock) => (
        <article key={stock.code} className="rounded-lg border border-stone-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-stone-500">{stock.code}</div>
              <h2 className="mt-1 text-lg font-bold text-stone-950">{stock.name}</h2>
              <div className="mt-1 text-sm text-stone-600">
                {[stock.market, stock.sector].filter(Boolean).join(" / ") || "-"}
              </div>
            </div>
            <FavoriteButton stock={stock} onStockChange={onStockChange} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Metric label="現在株価" value={formatYen(stock.price)} />
            <Metric label="100株購入額" value={formatYen(stock.purchase_amount)} />
            <Metric label="配当利回り" value={formatPercent(stock.dividend_yield)} />
            <Metric label="年間配当額" value={formatYen(stock.annual_dividend)} />
            <Metric label="配当性向" value={formatPercent(stock.payout_ratio)} />
            <Metric label="自己資本比率" value={formatPercent(stock.equity_ratio)} />
          </div>

          <div className="mt-4">
            <LabelList labels={stock.labels} />
          </div>

          <div className="mt-4">
            <MemoEditor stock={stock} onStockChange={onStockChange} />
          </div>

          <button
            type="button"
            onClick={() => navigate(`/stocks/${encodeURIComponent(stock.code)}`)}
            className="mt-4 w-full rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700"
          >
            詳細
          </button>
        </article>
      ))}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l-2 border-stone-200 py-1 pl-3">
      <div className="text-xs font-semibold text-stone-500">{label}</div>
      <div className="mt-1 text-sm font-bold text-stone-950">{value}</div>
    </div>
  );
}

function LabelList({ labels }: { labels: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
        <span key={label} className={`rounded-full px-2 py-1 text-xs font-bold ring-1 ${labelClass(label)}`}>
          {label}
        </span>
      ))}
    </div>
  );
}

function FavoriteButton({ stock, onStockChange }: { stock: Stock; onStockChange: (stock: Stock) => void }) {
  const [saving, setSaving] = useState(false);

  async function toggleFavorite() {
    setSaving(true);
    try {
      const updated = await updateWatchlist(stock.code, { is_favorite: !stock.is_favorite });
      onStockChange(updated);
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      disabled={saving}
      aria-label={stock.is_favorite ? "お気に入り解除" : "お気に入り登録"}
      onClick={toggleFavorite}
      className={`h-10 w-10 rounded-lg border text-lg font-bold transition ${
        stock.is_favorite ? "border-amber-300 bg-amber-100 text-amber-700" : "border-stone-300 bg-white text-stone-500 hover:bg-stone-50"
      }`}
    >
      {stock.is_favorite ? "★" : "☆"}
    </button>
  );
}

function MemoEditor({
  stock,
  onStockChange,
  compact = false
}: {
  stock: Stock;
  onStockChange: (stock: Stock) => void;
  compact?: boolean;
}) {
  const [memo, setMemo] = useState(stock.memo);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMemo(stock.memo);
  }, [stock.code, stock.memo]);

  async function saveMemo() {
    setSaving(true);
    try {
      const updated = await updateWatchlist(stock.code, { memo });
      onStockChange(updated);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
        rows={compact ? 2 : 3}
        className="w-full resize-y rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
      />
      <button
        type="button"
        disabled={saving || memo === stock.memo}
        onClick={saveMemo}
        className="self-start rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-stone-300"
      >
        保存
      </button>
    </div>
  );
}

function StockDetail({ code }: { code: string }) {
  const [stock, setStock] = useState<Stock | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchStock(code)
      .then(setStock)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "銘柄詳細を取得できませんでした。"))
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return <Alert>読み込み中...</Alert>;
  }
  if (error) {
    return <Alert tone="danger">{error}</Alert>;
  }
  if (!stock) {
    return <EmptyState />;
  }

  return (
    <>
      <button type="button" onClick={() => navigate("/")} className="self-start rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50">
        一覧へ戻る
      </button>

      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="text-sm font-semibold text-stone-500">{stock.code}</div>
            <h2 className="mt-1 text-3xl font-bold text-stone-950">{stock.name}</h2>
            <div className="mt-2 text-stone-600">{[stock.market, stock.sector].filter(Boolean).join(" / ") || "-"}</div>
          </div>
          <FavoriteButton stock={stock} onStockChange={setStock} />
        </div>
        <div className="mt-4">
          <LabelList labels={stock.labels} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <DetailSection title="基本情報">
          <DetailRow label="現在株価" value={formatYen(stock.price)} />
          <DetailRow label="100株購入額" value={formatYen(stock.purchase_amount)} />
          <DetailRow label="時価総額" value={formatOku(stock.market_cap)} />
          <DetailRow label="PER" value={formatNumber(stock.per, 2)} />
          <DetailRow label="PBR" value={formatNumber(stock.pbr, 2)} />
        </DetailSection>
        <DetailSection title="配当情報">
          <DetailRow label="配当利回り" value={formatPercent(stock.dividend_yield)} />
          <DetailRow label="1株配当" value={formatYen(stock.dividend_per_share)} />
          <DetailRow label="年間配当額" value={formatYen(stock.annual_dividend)} />
          <DetailRow label="税引後配当額" value={formatYen(stock.after_tax_dividend)} />
          <DetailRow label="NISA受取配当額" value={formatYen(stock.nisa_dividend)} />
          <DetailRow label="配当性向" value={formatPercent(stock.payout_ratio)} />
        </DetailSection>
        <DetailSection title="財務情報">
          <DetailRow label="自己資本比率" value={formatPercent(stock.equity_ratio)} />
          <DetailRow label="ROE" value={formatPercent(stock.roe)} />
          <DetailRow label="ROA" value={formatPercent(stock.roa)} />
          <DetailRow label="営業利益" value={formatNumber(stock.operating_profit)} />
          <DetailRow label="営業CF" value={formatNumber(stock.operating_cash_flow)} />
          <DetailRow label="FCF" value={formatNumber(stock.free_cash_flow)} />
          <DetailRow label="優待有無" value={stock.shareholder_benefit ? "あり" : "なし"} />
          <DetailRow label="権利月" value={stock.benefit_month ?? "-"} />
        </DetailSection>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <h3 className="text-lg font-bold text-stone-950">メモ</h3>
        <div className="mt-3">
          <MemoEditor stock={stock} onStockChange={setStock} />
        </div>
      </section>
    </>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-white p-5">
      <h3 className="text-lg font-bold text-stone-950">{title}</h3>
      <dl className="mt-4 grid gap-3">{children}</dl>
    </section>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-2 last:border-b-0">
      <dt className="text-sm text-stone-500">{label}</dt>
      <dd className="text-right text-sm font-bold text-stone-950">{value}</dd>
    </div>
  );
}

function ImportPage() {
  const [importType, setImportType] = useState<"stocks" | "holdings">("stocks");
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("CSVファイルを選択してください。");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = importType === "stocks" ? await importCsv(file) : await importHoldingsCsv(file);
      setResult(response);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "CSVを取り込めませんでした。");
    } finally {
      setLoading(false);
    }
  }

  async function handleTextImport() {
    const trimmed = csvText.trim();
    if (!trimmed) {
      setError("CSVテキストを入力してください。");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const textFile = new File([`\uFEFF${trimmed}\n`], importType === "stocks" ? "stocks_text.csv" : "holdings_text.csv", {
        type: "text/csv;charset=utf-8"
      });
      const response = importType === "stocks" ? await importCsv(textFile) : await importHoldingsCsv(textFile);
      setResult(response);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "CSVテキストを取り込めませんでした。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <h2 className="text-2xl font-bold text-stone-950">CSV取込</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => setImportType("stocks")}
            className={`rounded-lg border p-4 text-left ${importType === "stocks" ? "border-teal-300 bg-teal-50" : "border-stone-200 bg-white hover:bg-stone-50"}`}
          >
            <div className="font-bold text-stone-950">最新銘柄データ</div>
            <div className="mt-1 text-sm text-stone-600">株価、配当、PER/PBR、財務指標を更新します。</div>
          </button>
          <button
            type="button"
            onClick={() => setImportType("holdings")}
            className={`rounded-lg border p-4 text-left ${importType === "holdings" ? "border-teal-300 bg-teal-50" : "border-stone-200 bg-white hover:bg-stone-50"}`}
          >
            <div className="font-bold text-stone-950">保有銘柄データ</div>
            <div className="mt-1 text-sm text-stone-600">株数、取得単価、口座区分、保有理由を保存します。</div>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2"
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={loading} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-stone-300">
              {loading ? "取込中..." : "取り込む"}
            </button>
            <button type="button" onClick={() => navigate("/")} className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50">
              一覧へ
            </button>
            <button type="button" onClick={() => navigate("/holdings")} className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50">
              保有チェックへ
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <h3 className="text-lg font-bold text-stone-950">CSVテキストから取り込む</h3>
        <textarea
          value={csvText}
          onChange={(event) => setCsvText(event.target.value)}
          rows={8}
          placeholder="code,name,shares,average_price,account_type,..."
          className="mt-4 w-full resize-y rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
        />
        <button
          type="button"
          disabled={loading || !csvText.trim()}
          onClick={handleTextImport}
          className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-stone-300"
        >
          テキストを取り込む
        </button>
      </section>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      {result ? (
        <section className="rounded-lg border border-stone-200 bg-white p-5">
          <h3 className="text-lg font-bold text-stone-950">取込結果</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <ImportStat label="新規登録" value={`${result.imported_count}件`} />
            <ImportStat label="更新" value={`${result.updated_count}件`} />
            <ImportStat label="エラー" value={`${result.error_count}件`} />
          </div>
          <IssueList title="エラー行" issues={result.errors} tone="danger" />
          <IssueList title="警告" issues={result.warnings} />
        </section>
      ) : null}
    </>
  );
}

function ImportStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l-2 border-stone-200 py-1 pl-3">
      <div className="text-sm text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-stone-950">{value}</div>
    </div>
  );
}

function IssueList({ title, issues, tone = "warning" }: { title: string; issues: ImportResult["errors"]; tone?: "warning" | "danger" }) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <div className={`mt-4 rounded-lg border p-3 ${tone === "danger" ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}>
      <h4 className="text-sm font-bold text-stone-950">{title}</h4>
      <ul className="mt-2 grid gap-1 text-sm text-stone-700">
        {issues.map((issue, index) => (
          <li key={`${issue.row ?? "none"}-${issue.field ?? "field"}-${index}`}>
            {issue.row ? `${issue.row}行目: ` : ""}
            {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyState() {
  return (
    <section className="rounded-lg border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
      表示できる銘柄がありません。
    </section>
  );
}

function Alert({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "danger" }) {
  return (
    <div className={`rounded-lg border p-4 text-sm font-semibold ${tone === "danger" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}>
      {children}
    </div>
  );
}
