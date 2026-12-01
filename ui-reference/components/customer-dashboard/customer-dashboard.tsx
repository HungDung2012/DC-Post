"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowDownToLine,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  CircleAlert,
  Clock3,
  LocateFixed,
  MapPin,
  Menu,
  Package,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  Plus,
  RotateCcw,
  Truck,
  X,
  XCircle,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { customerDashboardData, type DashboardRange, type ShipmentStatus } from "./dashboard-data"
import { ShipmentDistributionChart, ShipmentVolumeChart } from "./dashboard-charts"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./customer-dashboard.module.css"

type DashboardState = "ready" | "loading" | "empty" | "error"

const rangeOptions: { value: DashboardRange; label: string }[] = [
  { value: "7ngay", label: "7 ngày gần nhất" },
  { value: "30ngay", label: "30 ngày qua" },
  { value: "90ngay", label: "90 ngày qua" },
]

const statusClasses: Record<ShipmentStatus, string> = {
  "Chờ lấy hàng": styles.statusAwaiting,
  "Đang vận chuyển": styles.statusTransit,
  "Giao thành công": styles.statusDelivered,
  "Giao thất bại": styles.statusFailed,
  "Đã hủy": styles.statusCancelled,
}

function DashboardLoadingState() {
  return (
    <div className={styles.loadingStack} aria-label="Đang tải dữ liệu vận đơn" role="status">
      <div className={styles.statGrid}>
        {Array.from({ length: 6 }).map((_, index) => <Skeleton className={styles.statSkeleton} key={index} />)}
      </div>
      <div className={styles.chartGrid}>
        <Skeleton className={styles.chartSkeleton} />
        <Skeleton className={styles.chartSkeleton} />
      </div>
      <Skeleton className={styles.tableSkeleton} />
      <span className="sr-only">Đang tải tổng quan vận đơn…</span>
    </div>
  )
}

function DashboardErrorState() {
  return (
    <Alert variant="destructive" className={styles.errorAlert}>
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Chưa thể tải dữ liệu</AlertTitle>
      <AlertDescription>Dữ liệu tổng quan đang tạm thời không khả dụng. Vui lòng thử lại sau.</AlertDescription>
    </Alert>
  )
}

function MetricCard({
  title,
  value,
  caption,
  icon: Icon,
  tone,
}: {
  title: string
  value: number
  caption: string
  icon: typeof Package
  tone: string
}) {
  return (
    <Card className={styles.metricCard}>
      <CardHeader className={styles.metricHeader}>
        <CardTitle className={styles.metricTitle}>{title}</CardTitle>
        <span className={`${styles.metricIcon} ${tone}`}><Icon aria-hidden="true" /></span>
      </CardHeader>
      <CardContent className={styles.metricContent}>
        <strong className={styles.metricValue}>{value.toLocaleString("vi-VN")}</strong>
        <span className={styles.metricCaption}>{caption}</span>
      </CardContent>
    </Card>
  )
}

function RecentShipments({ range }: { range: DashboardRange }) {
  const shipments = customerDashboardData[range].shipments

  if (!shipments.length) {
    return (
      <Empty className={styles.emptyState}>
        <EmptyHeader>
          <EmptyMedia variant="icon"><PackageOpen aria-hidden="true" /></EmptyMedia>
          <EmptyTitle>Chưa có vận đơn nào</EmptyTitle>
          <EmptyDescription>Vận đơn của bạn sẽ xuất hiện tại đây sau khi được tạo.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className={styles.tableScroll}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Mã vận đơn</TableHead>
            <TableHead>Người nhận</TableHead>
            <TableHead className={styles.routeColumn}>Tuyến gửi</TableHead>
            <TableHead>Ngày tạo</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead><span className="sr-only">Thao tác</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shipments.map((shipment) => (
            <TableRow key={shipment.code}>
              <TableCell className={styles.shipmentCode}>{shipment.code}</TableCell>
              <TableCell>{shipment.recipient}</TableCell>
              <TableCell className={styles.routeColumn}><span className={styles.routeCell}><MapPin aria-hidden="true" />{shipment.route}</span></TableCell>
              <TableCell className={styles.dateCell}>{shipment.createdAt}</TableCell>
              <TableCell><Badge variant="outline" className={`${styles.statusBadge} ${statusClasses[shipment.status]}`}>{shipment.status}</Badge></TableCell>
              <TableCell>
                <Link className={styles.rowLink} href={`/dashboard/shipments/${encodeURIComponent(shipment.code)}`} aria-label={`Xem chi tiết vận đơn ${shipment.code}`}>
                  <ArrowRight aria-hidden="true" />
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function CustomerDashboard({ state = "ready" }: { state?: DashboardState }) {
  const [range, setRange] = useState<DashboardRange>("30ngay")
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const data = customerDashboardData[range]

  return (
    <div className={styles.dashboardRoot}>
      <DashboardSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        drawerRef={drawerRef}
      />

      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <Button
              ref={mobileTriggerRef}
              className={styles.mobileMenuButton}
              variant="outline"
              size="icon"
              aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={mobileOpen}
              aria-controls="customer-navigation"
              onClick={() => setMobileOpen((value) => !value)}
            >
              {mobileOpen ? <X data-icon="inline-start" /> : <Menu data-icon="inline-start" />}
            </Button>
            <Breadcrumb>
              <BreadcrumbList className={styles.breadcrumbList}>
                <BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem><BreadcrumbPage>Tổng quan</BreadcrumbPage></BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div className={styles.topbarActions}>
            <span className={styles.accountLabel}>Tài khoản khách hàng</span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" className={styles.profileTrigger} aria-label="Mở menu tài khoản">
                    <Avatar className={styles.profileAvatar}><AvatarFallback>MA</AvatarFallback></Avatar>
                    <span className={styles.profileName}>Minh Anh</span>
                    <ChevronDown aria-hidden="true" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className={styles.profileMenu}>
                <div className={styles.profileMenuSummary}>
                  <span className={styles.profileMenuName}>Nguyễn Minh Anh</span>
                  <span className={styles.profileMenuEmail}>minhanh@example.vn</span>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/dashboard/profile" />}><span>Thông tin cá nhân</span></DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/dashboard/change-password" />}><span>Đổi mật khẩu</span></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/" />}><span>Về trang chủ</span></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className={styles.dashboardContent}>
          <section className={styles.welcomeSection} aria-labelledby="dashboard-title">
            <div>
              <p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p>
              <h1 id="dashboard-title">Xin chào, Minh Anh</h1>
              <p className={styles.welcomeCopy}>Theo dõi hành trình những kiện hàng bạn gửi, tất cả trong một nơi.</p>
            </div>
            <Button nativeButton={false} role="link" className={styles.createButton} render={<Link href="/dashboard/shipments/create" />}>
              <Plus data-icon="inline-start" />
              Tạo vận đơn
            </Button>
          </section>
          <div className={styles.toolbar}>
            <div className={styles.sectionHeading}>
              <h2>Tổng quan vận đơn</h2>
              <span>Dữ liệu trong khoảng thời gian đã chọn</span>
            </div>
            <div className={styles.rangeControl}>
              <CalendarDays aria-hidden="true" />
              <label className="sr-only" htmlFor="dashboard-range">Khoảng thời gian</label>
              <Select items={rangeOptions} value={range} onValueChange={(value) => value && setRange(value as DashboardRange)}>
                <SelectTrigger id="dashboard-range" className={styles.rangeSelect} aria-label="Khoảng thời gian">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectGroup>
                    {rangeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          {state === "loading" ? (
            <DashboardLoadingState />
          ) : state === "error" ? (
            <DashboardErrorState />
          ) : state === "empty" ? (
            <Empty className={styles.pageEmptyState}>
              <EmptyHeader>
                <EmptyMedia variant="icon"><PackageOpen aria-hidden="true" /></EmptyMedia>
                <EmptyTitle>Chưa có vận đơn trong khoảng thời gian này</EmptyTitle>
                <EmptyDescription>Hãy tạo vận đơn đầu tiên để bắt đầu theo dõi hành trình gửi hàng.</EmptyDescription>
              </EmptyHeader>
              <Button nativeButton={false} role="link" render={<Link href="/dashboard/shipments/create" />}><Plus data-icon="inline-start" />Tạo vận đơn</Button>
            </Empty>
          ) : (
            <>
              <section className={styles.statGrid} aria-label="Thống kê vận đơn">
                <MetricCard title="Tổng vận đơn" value={data.stats.total} caption="Trong khoảng đã chọn" icon={Package} tone={styles.iconBlue} />
                <MetricCard title="Chờ lấy / gửi" value={data.stats.awaiting} caption="Đang chờ bàn giao" icon={Clock3} tone={styles.iconAmber} />
                <MetricCard title="Đang vận chuyển" value={data.stats.inTransit} caption="Trên hành trình giao" icon={Truck} tone={styles.iconIndigo} />
                <MetricCard title="Giao thành công" value={data.stats.delivered} caption="Đã giao đến người nhận" icon={PackageCheck} tone={styles.iconGreen} />
                <MetricCard title="Giao thất bại" value={data.stats.failed} caption="Cần theo dõi thêm" icon={CircleAlert} tone={styles.iconRed} />
                <MetricCard title="Đã hủy" value={data.stats.cancelled} caption="Vận đơn đã hủy" icon={XCircle} tone={styles.iconSlate} />
              </section>

              <section className={styles.chartGrid} aria-label="Biểu đồ vận đơn">
                <Card className={styles.panel}>
                  <CardHeader className={styles.panelHeader}>
                    <div>
                      <CardTitle className={styles.panelTitle}>Sản lượng vận đơn</CardTitle>
                      <p className={styles.panelDescription}>Đơn tạo mới và giao thành công theo thời gian</p>
                    </div>
                    <Badge variant="secondary" className={styles.subtleBadge}><ArrowDownToLine aria-hidden="true" />Đơn vị: vận đơn</Badge>
                  </CardHeader>
                  <CardContent className={styles.chartCardContent}>
                    <ShipmentVolumeChart data={data} />
                    <div className={styles.volumeLegend} aria-label="Chú giải sản lượng">
                      <span><i className={styles.volumeDotBlue} />Đơn đã tạo</span>
                      <span><i className={styles.volumeDotTeal} />Giao thành công</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className={styles.panel}>
                  <CardHeader className={styles.panelHeader}>
                    <div>
                      <CardTitle className={styles.panelTitle}>Phân bổ trạng thái</CardTitle>
                      <p className={styles.panelDescription}>Tình trạng các vận đơn của bạn</p>
                    </div>
                  </CardHeader>
                  <CardContent className={styles.chartCardContent}>
                    <ShipmentDistributionChart data={data} />
                  </CardContent>
                </Card>
              </section>

              <Card className={styles.panel}>
                <CardHeader className={styles.tableHeader}>
                  <div>
                    <CardTitle className={styles.panelTitle}>Vận đơn gần đây</CardTitle>
                    <p className={styles.panelDescription}>Những đơn hàng mới nhất của bạn</p>
                  </div>
                  <Link className={styles.viewAllLink} href="/tra-cuu">Tra cứu vận đơn <ArrowRight aria-hidden="true" /></Link>
                </CardHeader>
                <CardContent className={styles.tableCardContent}>
                  <RecentShipments range={range} />
                </CardContent>
              </Card>

              <section className={styles.quickActions} aria-labelledby="quick-actions-title">
                <div className={styles.sectionHeading}>
                  <h2 id="quick-actions-title">Thao tác nhanh</h2>
                  <span>Tiết kiệm thời gian cho hành trình gửi hàng</span>
                </div>
                <div className={styles.actionGrid}>
                  <Link href="/dashboard/shipments/create" className={styles.actionCard}>
                    <span className={`${styles.actionIcon} ${styles.actionIconBlue}`}><PackagePlus aria-hidden="true" /></span>
                    <span className={styles.actionCopy}><strong>Tạo vận đơn mới</strong><small>Chuẩn bị gửi một kiện hàng</small></span>
                    <ArrowRight className={styles.actionArrow} aria-hidden="true" />
                  </Link>
                  <Link href="/dashboard/shipments" className={styles.actionCard}>
                    <span className={`${styles.actionIcon} ${styles.actionIconGreen}`}><LocateFixed aria-hidden="true" /></span>
                    <span className={styles.actionCopy}><strong>Quản lý vận đơn</strong><small>Tìm và xem chi tiết vận đơn</small></span>
                    <ArrowRight className={styles.actionArrow} aria-hidden="true" />
                  </Link>
                  <Link href="/dashboard/payments" className={styles.actionCard}>
                    <span className={`${styles.actionIcon} ${styles.actionIconAmber}`}><RotateCcw aria-hidden="true" /></span>
                    <span className={styles.actionCopy}><strong>Lịch sử thanh toán</strong><small>Xem các giao dịch của bạn</small></span>
                    <ArrowRight className={styles.actionArrow} aria-hidden="true" />
                  </Link>
                </div>
              </section>
              <footer className={styles.dashboardFooter}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
