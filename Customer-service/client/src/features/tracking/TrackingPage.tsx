import { useParams } from "react-router-dom";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { ArrowRight, PackageCheck } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/public-site-chrome";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { dateTime, errorMessage } from "@/lib/format";
import { publicTrackingRefreshInterval } from "@/features/shipments/workflow";
import { getPublicTracking } from "./api";

export function TrackingForm({ initialCode = "" }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode);
  const [submitted, setSubmitted] = useState(initialCode.trim());
  const inputId = useId();
  const tracking = useQuery({
    queryKey: ["public-tracking", submitted],
    queryFn: ({ signal }) => getPublicTracking(submitted, signal),
    enabled: Boolean(submitted),
    retry: false,
    refetchInterval: query => publicTrackingRefreshInterval(
      query.state.data?.sourceStatus,
      axios.isAxiosError(query.state.error) ? query.state.error.response?.status : undefined,
    ),
    refetchIntervalInBackground: false,
  });
  return (
    <div className="tracking-card tracking-card--section">
      <form
        className="tracking-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) {
            if (submitted === code.trim()) void tracking.refetch();
            else setSubmitted(code.trim());
          }
        }}
      >
        <label className="tracking-label" htmlFor={inputId}>
          Tra cứu vận đơn
        </label>
        <div className="tracking-controls">
          <div className="tracking-input-wrap">
            <PackageCheck size={19} />
            <input
              id={inputId}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setSubmitted("");
              }}
              placeholder="Nhập mã vận đơn của bạn"
              required
              maxLength={100}
            />
          </div>
          <button
            className="button button-primary tracking-submit"
            type="submit"
            disabled={Boolean(submitted) && tracking.isFetching}
          >
            Tra cứu <ArrowRight size={17} />
          </button>
        </div>
        <p className="tracking-hint">Tự cập nhật mỗi 15 giây khi vận đơn chưa kết thúc.</p>
      </form>
      {submitted && tracking.isPending && <p role="status">Đang tra cứu vận đơn…</p>}
      {submitted && tracking.error && (
        <p className="auth-notice" role="alert">
          {axios.isAxiosError(tracking.error) && tracking.error.response?.status === 404
            ? "Chưa tìm thấy mã vận đơn này. Vui lòng kiểm tra mã hoặc thử lại sau khi đơn được tiếp nhận."
            : errorMessage(tracking.error)}
        </p>
      )}
      {submitted && tracking.data && (
        <section className="public-tracking-result" aria-label="Hành trình vận đơn">
          <h2>Vận đơn {tracking.data.trackingCode}</h2>
          <StatusBadge value={tracking.data.sourceStatus} />
          <p>Cập nhật: {dateTime(tracking.data.updatedAt)}</p>
          {tracking.data.publicEvents.length === 0 ? (
            <p>Vận đơn đã được tiếp nhận, chưa có mốc vận chuyển tiếp theo.</p>
          ) : (
            <ol className="public-tracking-events">
              {tracking.data.publicEvents.map((event, index) => (
                <li key={`${event.occurredAt}-${event.sourceStatus}-${index}`}>
                  <StatusBadge value={event.sourceStatus} />
                  <time dateTime={event.occurredAt}>{dateTime(event.occurredAt)}</time>
                  {event.area && <span>{event.area}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}

export function TrackingPage() {
  const { trackingCode } = useParams();
  return (
    <main className="public-page">
      <PublicHeader active="tracking" />
      <section className="tracking-page-hero">
        <div className="container">
          <div className="tracking-page-heading">
            <span className="eyebrow">THEO DÕI HÀNH TRÌNH</span>
            <h1>
              Đơn hàng của bạn,
              <br />
              <span>đang ở đâu?</span>
            </h1>
            <p>Tra cứu hành trình bằng mã vận đơn.</p>
          </div>
          <TrackingForm key={trackingCode} initialCode={trackingCode} />
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}
