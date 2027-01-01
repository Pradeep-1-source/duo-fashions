import React from 'react';
import { Calendar, IndianRupee, RotateCcw } from 'lucide-react';
import {
  computeSalesSummary,
  getDefaultDateKeys,
  OrderDateFilterMode,
  OrderDateFilterState,
} from '../../lib/orderAnalytics';
import { OrderRecord } from '../../types';

interface OrderSalesAnalyticsBarProps {
  allOrders: OrderRecord[];
  filteredOrders: OrderRecord[];
  filter?: OrderDateFilterState;
  onFilterChange?: (next: OrderDateFilterState) => void;
  showFilterControls?: boolean;
}

export function OrderSalesAnalyticsBar({
  allOrders,
  filteredOrders,
  filter,
  onFilterChange,
  showFilterControls = true,
}: OrderSalesAnalyticsBarProps) {
  const metrics = computeSalesSummary(allOrders, filteredOrders);
  const { todayKey, monthKey } = getDefaultDateKeys();

  const quickButtons: { mode: OrderDateFilterMode; label: string }[] = [
    { mode: 'all', label: 'All Time' },
    { mode: 'today', label: 'Today' },
    { mode: 'yesterday', label: 'Yesterday' },
    { mode: 'this_month', label: 'This Month' },
  ];

  const cards = [
    {
      id: 'today',
      label: 'Today Sales',
      revenue: metrics.today.paidRevenue,
      paidCount: metrics.today.paidCount,
      totalCount: metrics.today.totalOrders,
      pill: 'bg-[#E3F5EC] text-[#059669]',
    },
    {
      id: 'yesterday',
      label: 'Yesterday Sales',
      revenue: metrics.yesterday.paidRevenue,
      paidCount: metrics.yesterday.paidCount,
      totalCount: metrics.yesterday.totalOrders,
      pill: 'bg-[#F2E8D8] text-[#7A5C34]',
    },
    {
      id: 'month',
      label: 'This Month Sales',
      revenue: metrics.thisMonth.paidRevenue,
      paidCount: metrics.thisMonth.paidCount,
      totalCount: metrics.thisMonth.totalOrders,
      pill: 'bg-[#EFE5D5] text-[#141414]',
    },
    ...(showFilterControls && filter
      ? [
          {
            id: 'filtered',
            label:
              filter.mode === 'day' && filter.dayValue
                ? `Selected Day (${filter.dayValue})`
                : filter.mode === 'month' && filter.monthValue
                  ? `Selected Month (${filter.monthValue})`
                  : filter.mode === 'all'
                    ? 'All Matching Orders'
                    : 'Active Filter Sales',
            revenue: metrics.filtered.paidRevenue,
            paidCount: metrics.filtered.paidCount,
            totalCount: metrics.filtered.totalOrders,
            pill: 'bg-[#141414] text-[#DFC18D]',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Sales Cards: Today / Yesterday / Month / Active Filter */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          cards.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
        } gap-4`}
        data-testid="sales-summary-cards"
      >
        {cards.map((card) => (
          <div
            key={card.id}
            data-testid={`sales-card-${card.id}`}
            className="rounded-[20px] bg-white border border-[#E4D9C8] p-5 shadow-xs space-y-2"
          >
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] ${card.pill}`}
            >
              <IndianRupee className="w-3 h-3" /> {card.label}
            </span>
            <p className="font-display text-2xl font-bold text-[#141414]">
              ₹{card.revenue.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-[#5C564E]">
              <strong>{card.paidCount}</strong> paid · {card.totalCount} total order
              {card.totalCount === 1 ? '' : 's'}
            </p>
          </div>
        ))}
      </div>

      {/* Interactive Day & Month Filter Controls */}
      {showFilterControls && filter && onFilterChange && (
        <div
          data-testid="order-date-filter-bar"
          className="rounded-[20px] bg-white border border-[#E4D9C8] p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em] text-[#8C6B3F] mr-1">
              <Calendar className="w-3.5 h-3.5" /> Filter Orders:
            </span>
            {quickButtons.map((btn) => (
              <button
                key={btn.mode}
                type="button"
                data-testid={`filter-mode-${btn.mode}`}
                onClick={() => onFilterChange({ ...filter, mode: btn.mode })}
                className={`px-3.5 py-1.5 rounded-full font-bold uppercase tracking-[0.1em] text-[11px] transition-colors cursor-pointer ${
                  filter.mode === btn.mode
                    ? 'bg-[#141414] text-white'
                    : 'bg-[#FAF6EE] border border-[#DFD6C7] text-[#5C564E] hover:border-[#9E7E52]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-[#5C564E] uppercase tracking-[0.08em]">
                By Day:
              </span>
              <input
                type="date"
                data-testid="filter-by-day-input"
                value={filter.mode === 'day' ? filter.dayValue : ''}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    mode: e.target.value ? 'day' : 'all',
                    dayValue: e.target.value || todayKey,
                  })
                }
                className="rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-2.5 py-1.5 text-xs font-semibold"
              />
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-[#5C564E] uppercase tracking-[0.08em]">
                By Month:
              </span>
              <input
                type="month"
                data-testid="filter-by-month-input"
                value={filter.mode === 'month' ? filter.monthValue : ''}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    mode: e.target.value ? 'month' : 'all',
                    monthValue: e.target.value || monthKey,
                  })
                }
                className="rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-2.5 py-1.5 text-xs font-semibold"
              />
            </label>

            {filter.mode !== 'all' && (
              <button
                type="button"
                data-testid="filter-reset-btn"
                onClick={() =>
                  onFilterChange({
                    mode: 'all',
                    dayValue: todayKey,
                    monthValue: monthKey,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#DFD6C7] text-[#5C564E] hover:text-[#141414] hover:border-[#141414] font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
