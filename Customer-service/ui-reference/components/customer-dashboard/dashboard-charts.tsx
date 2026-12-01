"use client"

import {
  Area,
  AreaChart,
  CartesianGrid,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { DashboardData } from "./dashboard-data"
import styles from "./customer-dashboard.module.css"

const volumeConfig = {
  created: { label: "Đơn đã tạo", color: "var(--chart-1)" },
  delivered: { label: "Giao thành công", color: "var(--chart-2)" },
} satisfies ChartConfig

const distributionConfig = {
  awaiting: { label: "Chờ lấy hàng", color: "var(--chart-4)" },
  transit: { label: "Đang vận chuyển", color: "var(--chart-1)" },
  delivered: { label: "Giao thành công", color: "var(--chart-3)" },
  failed: { label: "Giao thất bại", color: "var(--chart-5)" },
  cancelled: { label: "Đã hủy", color: "var(--chart-2)" },
} satisfies ChartConfig

const statusColors = [
  "var(--chart-4)",
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-5)",
  "var(--chart-2)",
]

export function ShipmentVolumeChart({ data }: { data: DashboardData }) {
  return (
    <div className={styles.volumeChart}>
      <ChartContainer config={volumeConfig} className="h-[250px] w-full">
        <AreaChart accessibilityLayer data={data.volume} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="volumeCreated" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-created)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--color-created)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="volumeDelivered" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-delivered)" stopOpacity={0.14} />
              <stop offset="100%" stopColor="var(--color-delivered)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={10} />
          <YAxis axisLine={false} tickLine={false} tickMargin={10} width={34} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Area dataKey="created" type="monotone" stroke="var(--color-created)" strokeWidth={2.5} fill="url(#volumeCreated)" />
          <Area dataKey="delivered" type="monotone" stroke="var(--color-delivered)" strokeWidth={2.5} fill="url(#volumeDelivered)" />
        </AreaChart>
      </ChartContainer>
    </div>
  )
}

export function ShipmentDistributionChart({ data }: { data: DashboardData }) {
  const total = data.distribution.reduce((sum, item) => sum + item.value, 0)

  return (
    <div className={styles.distributionContent}>
      <div className={styles.donutChart}>
        <ChartContainer config={distributionConfig} className="h-[230px] w-full">
          <PieChart accessibilityLayer>
            <ChartTooltip content={<ChartTooltipContent hideLabel />} />
            <Pie
              data={data.distribution.map((item, index) => ({ ...item, fill: statusColors[index] }))}
              dataKey="value"
              nameKey="name"
              innerRadius={64}
              outerRadius={91}
              paddingAngle={3}
              stroke="var(--card)"
              strokeWidth={3}
              isAnimationActive={false}
            />
          </PieChart>
        </ChartContainer>
        <div className={styles.donutCenter} aria-hidden="true">
          <strong>{total.toLocaleString("vi-VN")}</strong>
          <span>vận đơn</span>
        </div>
      </div>
      <ul className={styles.distributionLegend} aria-label="Chú giải trạng thái vận đơn">
        {data.distribution.map((item, index) => (
          <li key={item.name}>
            <span className={styles.legendName}>
              <span className={styles.legendDot} style={{ backgroundColor: statusColors[index] }} />
              {item.name}
            </span>
            <span className={styles.legendValue}>{item.value.toLocaleString("vi-VN")}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
