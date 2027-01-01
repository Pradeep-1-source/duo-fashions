import type { OrderRecord } from '../types';

export type OrderDateFilterMode =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_month'
  | 'day'
  | 'month';

export interface OrderDateFilterState {
  mode: OrderDateFilterMode;
  dayValue: string; // YYYY-MM-DD
  monthValue: string; // YYYY-MM
}

export function toLocalDateKey(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalMonthKey(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getDefaultDateKeys(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return {
    todayKey: toLocalDateKey(today),
    yesterdayKey: toLocalDateKey(yesterday),
    monthKey: toLocalMonthKey(today),
  };
}

export function filterOrdersByDate(
  orders: OrderRecord[],
  filter: OrderDateFilterState,
  now = new Date()
): OrderRecord[] {
  if (filter.mode === 'all') return orders;
  const { todayKey, yesterdayKey, monthKey } = getDefaultDateKeys(now);

  return orders.filter((ord) => {
    const dk = toLocalDateKey(ord.created_at);
    const mk = toLocalMonthKey(ord.created_at);
    switch (filter.mode) {
      case 'today':
        return dk === todayKey;
      case 'yesterday':
        return dk === yesterdayKey;
      case 'this_month':
        return mk === monthKey;
      case 'day':
        return !filter.dayValue || dk === filter.dayValue;
      case 'month':
        return !filter.monthValue || mk === filter.monthValue;
      default:
        return true;
    }
  });
}

export interface PeriodSalesMetric {
  paidRevenue: number;
  paidCount: number;
  totalOrders: number;
}

export interface SalesSummaryMetrics {
  today: PeriodSalesMetric;
  yesterday: PeriodSalesMetric;
  thisMonth: PeriodSalesMetric;
  filtered: PeriodSalesMetric;
}

function aggregateMetrics(orders: OrderRecord[]): PeriodSalesMetric {
  let paidRevenue = 0;
  let paidCount = 0;
  for (const o of orders) {
    if (o.payment_status === 'paid') {
      paidRevenue += Number(o.grand_total || 0);
      paidCount += 1;
    }
  }
  return {
    paidRevenue: Math.round(paidRevenue * 100) / 100,
    paidCount,
    totalOrders: orders.length,
  };
}

export function computeSalesSummary(
  orders: OrderRecord[],
  filteredOrders: OrderRecord[],
  now = new Date()
): SalesSummaryMetrics {
  const { todayKey, yesterdayKey, monthKey } = getDefaultDateKeys(now);
  const todayList = orders.filter((o) => toLocalDateKey(o.created_at) === todayKey);
  const yesterdayList = orders.filter((o) => toLocalDateKey(o.created_at) === yesterdayKey);
  const monthList = orders.filter((o) => toLocalMonthKey(o.created_at) === monthKey);

  return {
    today: aggregateMetrics(todayList),
    yesterday: aggregateMetrics(yesterdayList),
    thisMonth: aggregateMetrics(monthList),
    filtered: aggregateMetrics(filteredOrders),
  };
}
