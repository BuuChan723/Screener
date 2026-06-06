export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return new Intl.NumberFormat("ja-JP", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

export function formatYen(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${formatNumber(Math.round(value))}円`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${formatNumber(value, 2)}%`;
}

export function formatOku(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${formatNumber(value, 0)}億円`;
}

export function labelClass(label: string): string {
  switch (label) {
    case "買い候補":
      return "bg-teal-50 text-teal-800 ring-teal-200";
    case "NISA候補":
      return "bg-sky-50 text-sky-800 ring-sky-200";
    case "高配当罠注意":
      return "bg-rose-50 text-rose-800 ring-rose-200";
    case "決算確認必須":
      return "bg-amber-50 text-amber-900 ring-amber-200";
    case "優待目的ならあり":
      return "bg-lime-50 text-lime-800 ring-lime-200";
    case "配当リスク確認":
    case "含み損要因確認":
      return "bg-rose-50 text-rose-800 ring-rose-200";
    case "決算確認":
    case "利回り変化確認":
    case "割高感確認":
      return "bg-amber-50 text-amber-900 ring-amber-200";
    case "利益確定メモ確認":
      return "bg-sky-50 text-sky-800 ring-sky-200";
    case "保有理由メモ未入力":
      return "bg-stone-100 text-stone-800 ring-stone-300";
    case "定期点検":
      return "bg-teal-50 text-teal-800 ring-teal-200";
    default:
      return "bg-stone-100 text-stone-800 ring-stone-200";
  }
}
