import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DetailDialog } from "@/components/shared/DetailDialog";
import { AsyncState } from "@/components/shared/AsyncState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { http } from "@/lib/http";
import { money, dateTime, safeId } from "@/lib/format";
import type { Payment } from "./api";
export function PaymentDetailDialog({
  id,
  onClose,
}: {
  id: number;
  onClose: () => void;
}) {
  const { account } = useAuth();
  const query = useQuery({
    queryKey: ["payment", account?.id, id],
    queryFn: async ({ signal }) =>
      (await http.get<Payment>(`/api/v1/customer/payments/${id}`, { signal }))
        .data,
  });
  return (
    <DetailDialog title="Chi tiết thanh toán" onClose={onClose}>
      <AsyncState
        loading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
      >
        {query.data && (
          <>
            <dl className="detail-list">
              <div>
                <dt>Mã giao dịch</dt>
                <dd>{query.data.transactionRef || query.data.paymentId}</dd>
              </div>
              <div>
                <dt>Vận đơn</dt>
                <dd>
                  {safeId(query.data.shipmentId) ? <Link to={`/dashboard/shipments/${query.data.shipmentId}`}>
                    {query.data.trackingCode}
                  </Link> : 'Định danh không hợp lệ'}
                </dd>
              </div>
              <div>
                <dt>Số tiền</dt>
                <dd>{money(query.data.amount)}</dd>
              </div>
              <div>
                <dt>Phương thức</dt>
                <dd>
                  <StatusBadge value={query.data.paymentMethod} />
                </dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <StatusBadge value={query.data.paymentStatus} />
                </dd>
              </div>
              <div>
                <dt>Thời gian tạo</dt>
                <dd>{dateTime(query.data.createdAt)}</dd>
              </div>
              <div>
                <dt>Đã thanh toán lúc</dt>
                <dd>{dateTime(query.data.paidAt)}</dd>
              </div>
              <div>
                <dt>Hạn thanh toán</dt>
                <dd>{dateTime(query.data.expiresAt)}</dd>
              </div>
            </dl>
            <p className="muted-note">
              Kết quả được xác nhận bởi máy chủ. Làm mới trang không tạo giao
              dịch mới.
            </p>
          </>
        )}
      </AsyncState>
    </DetailDialog>
  );
}
