import { Link } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { PublicHeader, PublicFooter } from "@/components/public-site-chrome";
import { TrackingForm } from "@/features/tracking/TrackingPage";

import {
  ArrowRight,
  Box,
  ChevronRight,
  Clock3,
  MapPin,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";

const services = [
  {
    icon: MapPin,
    number: "01",
    title: "Lấy hàng tận nơi",
    body: "Chọn hình thức lấy hàng khi tạo vận đơn để gửi hàng từ địa chỉ của bạn.",
    link: "Bắt đầu gửi hàng",
  },
  {
    icon: PackageCheck,
    number: "02",
    title: "Gửi tại bưu cục",
    body: "Chọn hình thức gửi tại bưu cục và chuẩn bị kiện hàng để bàn giao.",
    link: "Tạo vận đơn",
  },
  {
    icon: Search,
    number: "03",
    title: "Theo dõi trực tuyến",
    body: "Nhập mã vận đơn để xem trạng thái và các mốc vận chuyển, không cần đăng nhập.",
    link: "Tra cứu vận đơn",
  },
];

const benefits = [
  {
    icon: Clock3,
    title: "Thuận tiện",
    body: "Tạo vận đơn và xem lại thông tin gửi hàng trong tài khoản.",
  },
  {
    icon: ShieldCheck,
    title: "Riêng tư",
    body: "Đăng nhập để quản lý thông tin tài khoản và vận đơn của bạn.",
  },
  {
    icon: Sparkles,
    title: "Minh bạch",
    body: "Xem trạng thái vận đơn và lịch sử thanh toán tại một nơi.",
  },
  {
    icon: Box,
    title: "Dễ dàng sử dụng",
    body: "Tạo và quản lý đơn hàng dễ dàng trên một nền tảng.",
  },
];

const steps = [
  "Tạo tài khoản",
  "Tạo đơn gửi hàng",
  "Bàn giao kiện hàng",
  "Theo dõi hành trình",
];

export function HomePage() {
  const { status } = useAuth();
  const sendTo =
    status === "authenticated"
      ? "/dashboard/shipments/create"
      : "/login?returnTo=%2Fdashboard%2Fshipments%2Fcreate";
  return (
    <main id="trang-chu">
      <PublicHeader active="home" />
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-image" />
        <div className="hero-shade" />
        <div className="container hero-inner">
          <div className="hero-copy">
            <div className="eyebrow eyebrow-light">
              <span className="eyebrow-line" /> SHIPFLOW · ĐỒNG HÀNH CÙNG BẠN
            </div>
            <h1 id="hero-title">
              Gửi trọn niềm tin.
              <br />
              <span>Quản lý mỗi hành trình.</span>
            </h1>
            <p className="hero-description">
              Tạo vận đơn, quản lý thanh toán và theo dõi thông tin gửi hàng của
              bạn cùng ShipFlow.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" to={sendTo}>
                Gửi hàng ngay <ArrowRight size={18} />
              </Link>
              <a className="button button-glass button-large" href="#tra-cuu">
                <Search size={17} /> Tra cứu vận đơn
              </a>
            </div>
          </div>
          <div className="hero-float">
            <span className="float-icon">
              <Truck size={19} />
            </span>
            <div>
              <strong>Quản lý vận đơn</strong>
              <span>Thông tin trong tầm tay</span>
            </div>
            <span className="float-status" />
          </div>
        </div>
      </section>

      <section className="tracking-section" id="tra-cuu">
        <div className="container tracking-layout">
          <div className="tracking-intro">
            <span className="eyebrow">
              <span className="eyebrow-line" /> HÀNH TRÌNH CỦA BẠN
            </span>
            <h2>
              Một mã vận đơn,
              <br />
              mọi thông tin <span>trong tầm tay.</span>
            </h2>
            <p>
              Tra cứu trạng thái đơn hàng nhanh chóng, dù bạn đang ở bất cứ đâu.
            </p>
          </div>
          <TrackingForm />
        </div>
      </section>

      <section className="services-section section-pad" id="dich-vu">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                <span className="eyebrow-line" /> DỊCH VỤ CỦA SHIPFLOW
              </span>
              <h2>
                Gửi hàng theo cách
                <br /> <span>bạn muốn.</span>
              </h2>
            </div>
            <p>
              Từ lúc nhận hàng đến khi giao tận tay, chúng tôi luôn sẵn sàng hỗ
              trợ bạn.
            </p>
          </div>
          <div className="service-grid">
            {services.map((service) => (
              <article className="service-item" key={service.number}>
                <div className="service-top">
                  <span className="service-icon">
                    <service.icon size={23} strokeWidth={1.7} />
                  </span>
                  <span className="service-number">{service.number}</span>
                </div>
                <h3>{service.title}</h3>
                <p>{service.body}</p>
                <Link to={service.number === "03" ? "/tracking" : sendTo}>
                  {service.link}
                  <ArrowRight size={15} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="benefits-section section-pad">
        <div className="container benefits-layout">
          <div className="benefits-lead">
            <span className="eyebrow eyebrow-light">
              <span className="eyebrow-line" /> LÝ DO CHỌN SHIPFLOW
            </span>
            <h2>
              Giao hàng tốt
              <br />
              bắt đầu từ <span>điều nhỏ.</span>
            </h2>
            <p>
              Mỗi trải nghiệm được chăm chút để bạn luôn cảm thấy an tâm khi gửi
              đi những điều quan trọng.
            </p>
            <Link className="text-link-light" to="/register">
              Trải nghiệm ShipFlow <ArrowRight size={16} />
            </Link>
          </div>
          <div className="benefits-grid">
            {benefits.map((benefit, index) => (
              <article className="benefit-item" key={benefit.title}>
                <span className="benefit-index">0{index + 1}</span>
                <span className="benefit-icon">
                  <benefit.icon size={21} strokeWidth={1.7} />
                </span>
                <h3>{benefit.title}</h3>
                <p>{benefit.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="steps-section section-pad">
        <div className="container">
          <div className="section-heading steps-heading">
            <div>
              <span className="eyebrow">
                <span className="eyebrow-line" /> BẮT ĐẦU THẬT DỄ DÀNG
              </span>
              <h2>
                Gửi hàng chỉ với <span>4 bước.</span>
              </h2>
            </div>
            <p>
              Đơn giản từ lần gửi đầu tiên.
              <br />
              Bạn đã sẵn sàng chưa?
            </p>
          </div>
          <div className="steps-list">
            {steps.map((step, index) => (
              <article className="step-item" key={step}>
                <span
                  className={`step-icon${index === 0 ? " step-icon--active" : ""}`}
                >
                  {index === 0 ? (
                    <Sparkles size={21} />
                  ) : index === 1 ? (
                    <Box size={21} />
                  ) : index === 2 ? (
                    <PackageCheck size={21} />
                  ) : (
                    <MapPin size={21} />
                  )}
                </span>
                <span className="step-number">BƯỚC 0{index + 1}</span>
                <h3>{step}</h3>
                {index < steps.length - 1 && (
                  <ChevronRight className="step-arrow" size={19} />
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-section">
        <div className="container cta-inner">
          <div>
            <span className="eyebrow eyebrow-light">
              <span className="eyebrow-line" /> SẴN SÀNG GỬI ĐI?
            </span>
            <h2>
              Mỗi hành trình tốt đẹp
              <br />
              đều bắt đầu từ <span>một lần gửi.</span>
            </h2>
            <p>Tạo tài khoản và trải nghiệm cách gửi hàng nhẹ nhàng hơn.</p>
          </div>
          <Link className="button button-white button-large" to="/register">
            Bắt đầu cùng ShipFlow <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <PublicFooter />
    </main>
  );
}
