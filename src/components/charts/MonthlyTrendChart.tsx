"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { formatCents } from "@/lib/utils";

export type MonthlyTrendDatum = {
  month: string;
  incomeCents: number;
  expenseCents: number; // bereits negativ
};

export function MonthlyTrendChart({ data }: { data: MonthlyTrendDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ left: 8, right: 16, top: 8, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="month"
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
        />
        <YAxis
          tickFormatter={(v) => formatCents(v)}
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
          width={90}
        />
        <ReferenceLine y={0} stroke="var(--border)" />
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
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="incomeCents" name="Einnahmen" fill="var(--success)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="expenseCents" name="Ausgaben" fill="var(--destructive)" radius={[0, 0, 4, 4]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}
