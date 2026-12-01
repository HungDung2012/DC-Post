import { useParams } from "react-router-dom";
import { useState } from "react";
import { ArrowRight, PackageCheck, Search } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/public-site-chrome";

export function TrackingForm({ initialCode = "" }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode);
  const [submitted, setSubmitted] = useState(false);
  return (
    <div className="tracking-card tracking-card--section">
      <form
        className="tracking-form"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(true);
        }}
      >
        <label className="tracking-label" htmlFor="tracking-code">
          Tra cứu vận đơn
        </label>
        <div className="tracking-controls">
          <div className="tracking-input-wrap">
            <PackageCheck size={19} />
            <input
              id="tracking-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setSubmitted(false);
              }}
              placeholder="Nhập mã vận đơn của bạn"
              required
            />
          </div>
          <button
            className="button button-primary tracking-submit"
            type="submit"
          >
            Tra cứu <ArrowRight size={17} />
          </button>
        </div>
        <p className="tracking-hint">Tra cứu công khai hiện chưa khả dụng.</p>
        {submitted && (
          <p className="auth-notice" role="status">
            Chưa thể tra cứu vận đơn công khai. Bạn có thể đăng nhập để xem vận
            đơn của mình.
          </p>
        )}
      </form>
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
      <section className="tracking-page-results">
        <div className="container">
          <div className="tracking-empty">
            <span className="tracking-empty-icon">
              <Search />
            </span>
            <h2>Tra cứu công khai chưa khả dụng</h2>
            <p>
              Dịch vụ đang chờ kết nối. Vui lòng đăng nhập để quản lý vận đơn
              của bạn.
            </p>
          </div>
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}
