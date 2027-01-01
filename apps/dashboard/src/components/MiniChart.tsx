"use client";

import React from "react";

interface BarChartProps {
  items: { label: string; value: number; color?: string }[];
  height?: number;
  valuePrefix?: string;
}

export function SimpleBarChart({ items, height = 160, valuePrefix = "" }: BarChartProps) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-end gap-2" style={{ height }}>
        {items.map((item) => {
          const pct = Math.max(4, Math.round((item.value / max) * 100));
          return (
            <div key={item.label} className="group flex flex-1 flex-col items-center gap-1.5">
              <div className="text-[10px] text-slate-400 opacity-0 transition group-hover:opacity-100">
                {valuePrefix}
                {item.value.toLocaleString()}
              </div>
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t-md transition-all"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: item.color ?? "#eab308",
                    minWidth: 14,
                  }}
                  title={`${item.label}: ${valuePrefix}${item.value.toLocaleString()}`}
                />
              </div>
              <div className="truncate text-[10px] text-slate-400">{item.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
