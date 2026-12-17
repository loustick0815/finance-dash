"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { formatCents } from "@/lib/utils";

export type CategoryBreakdownDatum = {
  categoryName: string;
  color: string;
  totalCents: number;
};

export function CategoryBreakdownChart({ data }: { data: CategoryBreakdownDatum[] }) {
  const sorted = [...data]
    .sort((a, b) => Math.abs(b.totalCents) - Math.abs(a.totalCents))
    .map((d) => ({ ...d, magnitudeCents: Math.abs(d.totalCents) }));

  return (
    <ResponsiveContainer width="100%" height={Math.max(200, sorted.length * 36)}>
      <BarChart data={sorted} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis
          type="number"
          tickFormatter={(v) => formatCents(Number(v))}
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="categoryName"
          width={140}
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
        />
        <Tooltip
          formatter={(value) => formatCents(Number(value))}
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            color: "var(--popover-foreground)",
            fontSize: 12,
          }}
        />
        <Bar dataKey="magnitudeCents" radius={[0, 4, 4, 0]} maxBarSize={20}>
          {sorted.map((d, i) => (
            <Cell key={i} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
