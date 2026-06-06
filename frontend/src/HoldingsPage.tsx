import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { fetchHoldings, updateHolding } from "./api";
import type { Holding, HoldingTotals } from "./types";
import { formatNumber, formatPercent, formatYen, labelClass } from "./utils";

function go(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function HoldingsPage() {
  const [query, setQuery] = useState("");
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [totals, setTotals] = useState<HoldingTotals>({
    acquisition_amount: 0,
    market_value: 0,
    unrealized_gain: 0,
    annual_dividend_current: 0,
    after_tax_dividend_current: 0
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHoldings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchHoldings(query);
      setHoldings(response.items);
      setTotals(response.totals);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保有銘柄を取得できませんでした。");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    loadHoldings();
  }, [loadHoldings]);

  const totalGainRate = useMemo(() => {
    if (!totals.acquisition_amount) {
      return null;
    }
    return (totals.unrealized_gain / totals.acquisition_amount) * 100;
  }, [totals.acquisition_amount, totals.unrealized_gain]);

  async function replaceHolding(updated: Holding) {
    setHoldings((current) => current.map((holding) => (holding.id === updated.id ? updated : holding)));
    await loadHoldings();
  }

  return (
    <>
      <section className="grid gap-3 md:grid-cols-5">
        <PortfolioStat label="取得額" value={formatYen(totals.acquisition_amount)} />
        <PortfolioStat label="評価額" value={formatYen(totals.market_value)} />
        <PortfolioStat label="評価損益" value={formatYen(totals.unrealized_gain)} accent={totals.unrealized_gain} />
        <PortfolioStat label="損益率" value={formatPercent(totalGainRate)} accent={totalGainRate} />
        <PortfolioStat label="年間配当予定" value={formatYen(totals.annual_dividend_current)} />
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <label className="flex flex-1 flex-col gap-1 text-sm font-semibold text-stone-700">
            コード・銘柄名
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-10 rounded-lg border border-stone-300 bg-white px-3 text-stone-900"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadHoldings}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              再読込
            </button>
            <button
              type="button"
              onClick={() => go("/import")}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              CSV取込
            </button>
          </div>
        </div>
      </section>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="text-sm text-stone-600">{loading ? "読み込み中..." : `${holdings.length}件を表示中`}</div>

      <HoldingTable holdings={holdings} onHoldingChange={replaceHolding} />
      <HoldingCards holdings={holdings} onHoldingChange={replaceHolding} />
    </>
  );
}

function PortfolioStat({ label, value, accent }: { label: string; value: string; accent?: number | null }) {
  const color =
    accent === undefined || accent === null
      ? "text-stone-950"
      : accent > 0
        ? "text-teal-700"
        : accent < 0
          ? "text-rose-700"
          : "text-stone-950";

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="text-sm text-stone-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${color}`}>{value}</div>
    </div>
  );
}

function HoldingTable({
  holdings,
  onHoldingChange
}: {
  holdings: Holding[];
  onHoldingChange: (holding: Holding) => void;
}) {
  if (holdings.length === 0) {
    return <EmptyState />;
  }

  return (
    <section className="hidden md:block">
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="min-w-[1520px] border-collapse text-left text-sm">
          <thead className="bg-stone-100 text-xs font-bold uppercase text-stone-600">
            <tr>
              <th className="px-3 py-3">銘柄</th>
              <th className="px-3 py-3">口座</th>
              <th className="px-3 py-3">株数</th>
              <th className="px-3 py-3">取得単価</th>
              <th className="px-3 py-3">現在株価</th>
              <th className="px-3 py-3">評価損益</th>
              <th className="px-3 py-3">損益率</th>
              <th className="px-3 py-3">配当予定</th>
              <th className="px-3 py-3">取得時利回り</th>
              <th className="px-3 py-3">現在利回り</th>
              <th className="px-3 py-3">取得時PER/PBR</th>
              <th className="px-3 py-3">現在PER/PBR</th>
              <th className="px-3 py-3">確認ラベル</th>
              <th className="px-3 py-3">理由・メモ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {holdings.map((holding) => (
              <tr key={holding.id} className="align-top hover:bg-stone-50">
                <td className="min-w-56 px-3 py-3">
                  <div className="font-semibold text-stone-950">{holding.code}</div>
                  <div className="mt-1 font-semibold text-stone-950">{holding.name}</div>
                  <div className="mt-1 text-xs text-stone-500">{[holding.market, holding.sector].filter(Boolean).join(" / ") || "-"}</div>
                </td>
                <td className="whitespace-nowrap px-3 py-3">{holding.account_type}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatNumber(holding.shares)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(holding.average_price)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(holding.current_price)}</td>
                <td className={`whitespace-nowrap px-3 py-3 font-bold ${valueColor(holding.unrealized_gain)}`}>{formatYen(holding.unrealized_gain)}</td>
                <td className={`whitespace-nowrap px-3 py-3 font-bold ${valueColor(holding.unrealized_gain_rate)}`}>{formatPercent(holding.unrealized_gain_rate)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatYen(holding.annual_dividend_current)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatPercent(holding.entry_dividend_yield)}</td>
                <td className="whitespace-nowrap px-3 py-3">{formatPercent(holding.current_dividend_yield)}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  {formatNumber(holding.entry_per, 2)} / {formatNumber(holding.entry_pbr, 2)}
                </td>
                <td className="whitespace-nowrap px-3 py-3">
                  {formatNumber(holding.current_per, 2)} / {formatNumber(holding.current_pbr, 2)}
                </td>
                <td className="min-w-52 px-3 py-3">
                  <HoldingLabelList labels={holding.labels} />
                </td>
                <td className="min-w-72 px-3 py-3">
                  <HoldingMemoEditor holding={holding} onHoldingChange={onHoldingChange} compact />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HoldingCards({
  holdings,
  onHoldingChange
}: {
  holdings: Holding[];
  onHoldingChange: (holding: Holding) => void;
}) {
  if (holdings.length === 0) {
    return (
      <div className="md:hidden">
        <EmptyState />
      </div>
    );
  }

  return (
    <section className="grid gap-3 md:hidden">
      {holdings.map((holding) => (
        <article key={holding.id} className="rounded-lg border border-stone-200 bg-white p-4">
          <div className="text-sm font-semibold text-stone-500">{holding.code}</div>
          <h2 className="mt-1 text-lg font-bold text-stone-950">{holding.name}</h2>
          <div className="mt-1 text-sm text-stone-600">{holding.account_type} / {formatNumber(holding.shares)}株</div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Metric label="取得単価" value={formatYen(holding.average_price)} />
            <Metric label="現在株価" value={formatYen(holding.current_price)} />
            <Metric label="評価損益" value={formatYen(holding.unrealized_gain)} tone={holding.unrealized_gain} />
            <Metric label="損益率" value={formatPercent(holding.unrealized_gain_rate)} tone={holding.unrealized_gain_rate} />
            <Metric label="取得時利回り" value={formatPercent(holding.entry_dividend_yield)} />
            <Metric label="現在利回り" value={formatPercent(holding.current_dividend_yield)} />
            <Metric label="年間配当予定" value={formatYen(holding.annual_dividend_current)} />
            <Metric label="税引後予定" value={formatYen(holding.after_tax_dividend_current)} />
          </div>

          <div className="mt-4">
            <HoldingLabelList labels={holding.labels} />
          </div>

          <div className="mt-4">
            <HoldingMemoEditor holding={holding} onHoldingChange={onHoldingChange} />
          </div>
        </article>
      ))}
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: number | null }) {
  return (
    <div className="border-l-2 border-stone-200 py-1 pl-3">
      <div className="text-xs font-semibold text-stone-500">{label}</div>
      <div className={`mt-1 text-sm font-bold ${valueColor(tone)}`}>{value}</div>
    </div>
  );
}

function HoldingMemoEditor({
  holding,
  onHoldingChange,
  compact = false
}: {
  holding: Holding;
  onHoldingChange: (holding: Holding) => void;
  compact?: boolean;
}) {
  const [reason, setReason] = useState(holding.holding_reason);
  const [memo, setMemo] = useState(holding.review_memo);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setReason(holding.holding_reason);
    setMemo(holding.review_memo);
  }, [holding.holding_reason, holding.id, holding.review_memo]);

  async function save() {
    setSaving(true);
    try {
      const updated = await updateHolding(holding.id, { holding_reason: reason, review_memo: memo });
      onHoldingChange(updated);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={compact ? 2 : 3}
        placeholder="保有理由"
        className="w-full resize-y rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
      />
      <textarea
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
        rows={compact ? 2 : 3}
        placeholder="次に確認すること"
        className="w-full resize-y rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
      />
      <button
        type="button"
        disabled={saving || (reason === holding.holding_reason && memo === holding.review_memo)}
        onClick={save}
        className="self-start rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-stone-300"
      >
        保存
      </button>
    </div>
  );
}

function HoldingLabelList({ labels }: { labels: string[] }) {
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

function valueColor(value?: number | null) {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return "text-stone-950";
  }
  if (value > 0) {
    return "text-teal-700";
  }
  if (value < 0) {
    return "text-rose-700";
  }
  return "text-stone-950";
}

function EmptyState() {
  return (
    <section className="rounded-lg border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
      表示できる保有銘柄がありません。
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
