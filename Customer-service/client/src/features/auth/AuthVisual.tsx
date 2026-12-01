import { ShieldCheck } from "lucide-react";
import { ShipFlowBrand } from "@/components/public-site-chrome";
export function AuthVisual({
  registration = false,
}: {
  registration?: boolean;
}) {
  return (
    <aside className="auth-visual">
      <div className="auth-visual-brand">
        <ShipFlowBrand />
      </div>
      <div className="auth-visual-copy">
        <span className="auth-kicker">
          <span className="auth-kicker-dot" /> SHIPFLOW · ĐỒNG HÀNH MỌI HÀNH
          TRÌNH
        </span>
        <h2>
          {registration ? (
            <>
              Mỗi hành trình
              <br />
              bắt đầu từ <span>một bước.</span>
            </>
          ) : (
            <>
              Gửi đi an tâm.
              <br />
              Nhận về <span>trọn vẹn.</span>
            </>
          )}
        </h2>
        <p>
          {registration
            ? "Tạo tài khoản ShipFlow để bắt đầu gửi hàng thuận tiện và theo dõi mọi hành trình của bạn."
            : "Đăng nhập để quản lý những hành trình giao hàng của bạn, tất cả trong một nơi."}
        </p>
      </div>
      <img
        className="auth-illustration"
        src="/shipflow-login.png"
        alt="Minh họa xe giao hàng ShipFlow và các kiện hàng"
      />
      <div className="auth-visual-note">
        <span>
          <ShieldCheck size={17} />
        </span>
        <div>
          <strong>Thông tin của bạn được tôn trọng</strong>
          <small>Trải nghiệm gửi hàng an tâm, minh bạch.</small>
        </div>
      </div>
      <div className="auth-visual-index">
        01 <span /> SHIPFLOW VIỆT NAM
      </div>
    </aside>
  );
}
