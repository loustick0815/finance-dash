"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCents } from "@/lib/utils";

export type ForecastDatum = {
  month: string;
  incomeCents: number;
  fixedCostsCents: number;
  variableCents: number;
  cumulativeNetCents: number;
};

const compact = (cents: number) => (Math.abs(cents) >= 100000 ? `${Math.round(cents / 10000) / 10}k` : `${Math.round(cents / 100)}`);

export function ForecastChart({ data }: { data: ForecastDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="month"
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
        />
        <YAxis
          tickFormatter={compact}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
          width={44}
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
        <Bar dataKey="incomeCents" name="Einnahmen" fill="#16a34a" maxBarSize={18} />
        <Bar dataKey="fixedCostsCents" name="Fixkosten" stackId="exp" fill="var(--chart-1)" maxBarSize={18} />
        <Bar dataKey="variableCents" name="Variable Ausgaben" stackId="exp" fill="var(--chart-3)" maxBarSize={18} radius={[4, 4, 0, 0]} />
        <Line type="monotone" dataKey="cumulativeNetCents" name="Saldo kumuliert" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
