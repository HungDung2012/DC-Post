import type { ReactNode } from "react";
import { LoaderCircle, CircleAlert, PackageOpen } from "lucide-react";
import { errorMessage } from "@/lib/format";
export function AsyncState({
  loading,
  error,
  empty,
  onRetry,
  message,
  children,
}: {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  onRetry?: () => void;
  message?: string;
  children?: ReactNode;
}) {
  if (loading)
    return (
      <div className="async-state" role="status">
        <LoaderCircle className="spin" />
        <p>Đang tải dữ liệu…</p>
      </div>
    );
  if (error)
    return (
      <div className="async-state" role="alert">
        <CircleAlert />
        <p>{errorMessage(error)}</p>
        {onRetry && (
          <button className="button button-ghost" onClick={onRetry}>
            Thử lại
          </button>
        )}
      </div>
    );
  if (empty)
    return (
      <div className="async-state" role="status">
        <PackageOpen />
        <p>{message || "Chưa có dữ liệu."}</p>
      </div>
    );
  return children;
}
