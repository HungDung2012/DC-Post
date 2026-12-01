import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { DetailDialog } from "@/components/shared/DetailDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Pagination } from "@/components/shared/Pagination";
import { useAuth } from "@/features/auth/AuthProvider";
import { http } from "@/lib/http";
import { dateTime, money, safeId } from "@/lib/format";
import styles from "./refunds.module.css";
interface Refund {
  refundId: number;
  paymentId: number;
  shipmentId: number;
  trackingCode: string;
  amount: number;
  currency: string;
  status: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED";
  createdAt: string;
  refundedAt: string | null;
  failureReason: string | null;
}
interface RefundPage {
  items: Refund[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
function RefundDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { account } = useAuth();
  const query = useQuery({
    queryKey: ["refund", account?.id, id],
    queryFn: async ({ signal }) =>
      (await http.get<Refund>(`/api/v1/customer/refunds/${id}`, { signal }))
        .data,
  });
  return (
    <DetailDialog title="Chi tiết hoàn tiền" onClose={onClose}>
      <AsyncState
        loading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
      >
        {query.data && (
          <>
            <dl className="detail-list">
              <div>
                <dt>Mã hoàn tiền</dt>
                <dd>{query.data.refundId}</dd>
              </div>
              <div>
                <dt>Giao dịch thanh toán</dt>
                <dd>{query.data.paymentId}</dd>
              </div>
              <div>
                <dt>Vận đơn</dt>
                <dd>
                  {safeId(query.data.shipmentId) ? <Link
                    className="text-link"
                    to={`/dashboard/shipments/${query.data.shipmentId}`}
                  >
                    {query.data.trackingCode}
                  </Link> : 'Định danh không hợp lệ'}
                </dd>
              </div>
              <div>
                <dt>Số tiền</dt>
                <dd>{money(query.data.amount)}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <StatusBadge value={query.data.status} />
                </dd>
              </div>
              <div>
                <dt>Ngày ghi nhận</dt>
                <dd>{dateTime(query.data.createdAt)}</dd>
              </div>
              <div>
                <dt>Ngày hoàn tất</dt>
                <dd>{dateTime(query.data.refundedAt)}</dd>
              </div>
              {query.data.failureReason && (
                <div>
                  <dt>Thông tin xử lý</dt>
                  <dd>{query.data.failureReason}</dd>
                </div>
              )}
            </dl>
            <p className="muted-note">
              Trạng thái và thời điểm hoàn tiền được lấy từ hệ thống. Màn hình
              này chỉ cung cấp thông tin.
            </p>
          </>
        )}
      </AsyncState>
    </DetailDialog>
  );
}
export function RefundsPage() {
  const { account } = useAuth();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [target, setTarget] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ["refunds", account?.id, page, size],
    queryFn: async ({ signal }) =>
      (
        await http.get<RefundPage>("/api/v1/customer/refunds", {
          signal,
          params: { page, size },
        })
      ).data,
  });
  return (
    <main className={styles.content}>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>TÀI CHÍNH CỦA BẠN</p>
          <h1>Lịch sử hoàn tiền</h1>
          <p>Theo dõi thông tin và trạng thái các khoản hoàn tiền.</p>
        </div>
        <span className={styles.trustMark}>
          <ShieldCheck size={16} />
          Thông tin hoàn tiền
        </span>
      </div>
      <div className={styles.metricGrid}>
        {["Tổng tiền đã hoàn", "Đang xử lý", "Hoàn tiền thành công", "Hoàn tiền thất bại"].map(
          (title) => (
            <Card className={styles.metricCard} key={title}>
              <CardHeader>
                <CardTitle>{title}</CardTitle>
                <span className={`${styles.metricIcon} ${styles.blue}`}><RotateCcw size={18} /></span>
              </CardHeader>
              <CardContent>
                <strong>—</strong>
                <span>Chưa có dữ liệu tổng hợp</span>
              </CardContent>
            </Card>
          ),
        )}
      </div>
      <Card className={styles.listCard}>
        <CardHeader className={styles.listHeader}>
          <CardTitle>Danh sách hoàn tiền</CardTitle>
        </CardHeader>
        <CardContent className={styles.listContent}>
          <div className={styles.filters}>
            <label className={`${styles.filterField} ${styles.searchField}`}><span>Tìm yêu cầu hoàn tiền</span><input disabled placeholder="Tìm kiếm chưa khả dụng" /></label>
            <label className={styles.filterField}><span>Trạng thái</span><select disabled><option>Bộ lọc chưa khả dụng</option></select></label>
            <label className={styles.filterField}><span>Từ ngày</span><input type="date" disabled /></label>
            <label className={styles.filterField}><span>Đến ngày</span><input type="date" disabled /></label>
          </div>
          <div className="table-toolbar">
            <p>Hiển thị các bản ghi hoàn tiền đã được hệ thống ghi nhận.</p>
            <label>
              Số dòng{" "}
              <select
                value={size}
                onChange={(event) => {
                  setSize(Number(event.target.value));
                  setPage(0);
                }}
              >
                {[10, 20, 50].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <AsyncState
            loading={query.isPending}
            error={query.error}
            empty={query.data?.items.length === 0}
            message="Chưa có bản ghi hoàn tiền."
            onRetry={() => void query.refetch()}
          >
            <div className="responsive-table financial-desktop">
              <table className="records-table">
                <thead>
                  <tr>
                    <th>Mã hoàn tiền</th>
                    <th>Vận đơn</th>
                    <th>Số tiền</th>
                    <th>Trạng thái</th>
                    <th>Ngày ghi nhận</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {query.data?.items.map((refund) => (
                    <tr key={refund.refundId}>
                      <td>#{refund.refundId}</td>
                      <td>
                        {safeId(refund.shipmentId) ? (
                          <Link
                            className="text-link"
                            to={`/dashboard/shipments/${refund.shipmentId}`}
                          >
                            {refund.trackingCode}
                          </Link>
                        ) : (
                          "Định danh không hợp lệ"
                        )}
                      </td>
                      <td>{money(refund.amount)}</td>
                      <td>
                        <StatusBadge value={refund.status} />
                      </td>
                      <td>{dateTime(refund.createdAt)}</td>
                      <td>
                        <button
                          className="text-link"
                          disabled={!safeId(refund.refundId)}
                          onClick={() => setTarget(refund.refundId)}
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="financial-mobile">{query.data?.items.map(refund => <article key={refund.refundId}><header><strong>#{refund.refundId}</strong><StatusBadge value={refund.status} /></header><p>{refund.trackingCode} · {dateTime(refund.createdAt)}</p><footer><strong>{money(refund.amount)}</strong><button className="text-link" disabled={!safeId(refund.refundId)} onClick={() => setTarget(refund.refundId)}>Chi tiết →</button></footer></article>)}</div>
          </AsyncState>
          {query.data && (
            <Pagination
              page={page}
              totalPages={query.data.totalPages}
              totalElements={query.data.totalElements}
              onChange={setPage}
            />
          )}
        </CardContent>
      </Card>
      <p className="muted-note">
        Danh sách phản ánh dữ liệu hiện có; việc hủy vận đơn không tự xác nhận
        tiền đã được hoàn.
      </p>
      {target && <RefundDetail id={target} onClose={() => setTarget(null)} />}
    </main>
  );
}
