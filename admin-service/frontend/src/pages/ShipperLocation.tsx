import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Col, Row, Space, Statistic, Tag, Typography, message } from 'antd'
import { EnvironmentOutlined, PlayCircleOutlined, StopOutlined, SendOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import api from '../api/client'

type PositionInfo = {
  latitude: number
  longitude: number
  accuracy: number
  speed: number | null
  heading: number | null
  timestamp: number
}

function distanceMeters(a: PositionInfo, b: PositionInfo) {
  const rad = (v: number) => v * Math.PI / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const lat1 = rad(a.latitude)
  const lat2 = rad(b.latitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export default function ShipperLocation() {
  const [sharing, setSharing] = useState(false)
  const [position, setPosition] = useState<PositionInfo | null>(null)
  const [lastSent, setLastSent] = useState<string>('Chưa gửi')
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')
  const watchId = useRef<number | null>(null)
  const lastSentAt = useRef(0)
  const lastSentPosition = useRef<PositionInfo | null>(null)
  const inFlight = useRef(false)

  const stopSharing = () => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current)
      watchId.current = null
    }
    setSharing(false)
    setSendState('idle')
    message.info('Đã dừng chia sẻ vị trí GPS')
  }

  const startSharing = () => {
    setError('')
    if (!window.isSecureContext) {
      setError('Trình duyệt chỉ cho phép định vị trên HTTPS hoặc localhost. Hãy mở trang này trên chính laptop bằng http://localhost:5173/delivery/location.')
      return
    }
    if (!navigator.geolocation) {
      setError('Trình duyệt hoặc thiết bị không hỗ trợ Geolocation.')
      return
    }
    if (watchId.current !== null) return

    setSharing(true)
    setSendState('sending')
    watchId.current = navigator.geolocation.watchPosition(async (geo) => {
      const current: PositionInfo = {
        latitude: geo.coords.latitude,
        longitude: geo.coords.longitude,
        accuracy: geo.coords.accuracy,
        speed: geo.coords.speed,
        heading: geo.coords.heading,
        timestamp: geo.timestamp
      }
      setPosition(current)
      setError('')

      const now = Date.now()
      const moved = lastSentPosition.current ? distanceMeters(lastSentPosition.current, current) : Number.POSITIVE_INFINITY
      const due = !lastSentPosition.current || now - lastSentAt.current >= 5000 || moved >= 15
      if (!due || inFlight.current) return

      inFlight.current = true
      lastSentAt.current = now
      setSendState('sending')
      try {
        await api.post('/shipper/location', {
          latitude: current.latitude,
          longitude: current.longitude,
          accuracy_m: current.accuracy,
          speed_mps: current.speed,
          heading_deg: current.heading,
          recorded_at: new Date(current.timestamp).toISOString()
        })
        lastSentPosition.current = current
        setLastSent(new Date().toLocaleTimeString('vi-VN'))
        setSendState('sent')
      } catch (requestError: any) {
        setSendState('error')
        setError(requestError.response?.data?.message || 'Không gửi được GPS. Hãy kiểm tra Backend và Kafka.')
      } finally {
        inFlight.current = false
      }
    }, (geoError) => {
      const descriptions: Record<number, string> = {
        1: 'Bạn chưa cấp quyền định vị cho trình duyệt. Hãy chọn Allow/Cho phép.',
        2: 'Windows chưa xác định được vị trí. Hãy bật Location services hoặc thử lại ở nơi có Wi-Fi.',
        3: 'Lấy vị trí quá thời gian chờ. Hãy thử lại.'
      }
      setError(descriptions[geoError.code] || geoError.message || 'Không lấy được vị trí GPS')
      setSharing(false)
      setSendState('error')
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
      watchId.current = null
    }, {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 20000
    })
  }

  useEffect(() => () => {
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current)
  }, [])

  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <span className="section-kicker">ĐỊNH VỊ NHÂN VIÊN</span>
        <Typography.Title level={2}>Chia sẻ vị trí GPS</Typography.Title>
        <Typography.Text type="secondary">Gửi vị trí laptop về hệ thống qua Kafka để Admin theo dõi trên bản đồ.</Typography.Text>
      </div>
      <Tag color={sharing ? 'success' : 'default'}>{sharing ? 'Đang chia sẻ' : 'Đang tắt'}</Tag>
    </div>

    {!window.isSecureContext && <Alert type="warning" showIcon message="Cần mở trên localhost hoặc HTTPS để trình duyệt cho phép lấy GPS." description="Trên laptop lấy GPS, mở http://localhost:5173/delivery/location. Không mở bằng IP LAN ở thiết bị lấy GPS." />}
    {error && <Alert type="error" showIcon message={error} />}

    <Card bordered={false} className="gps-control-card">
      <div className="gps-control-heading">
        <div className="gps-control-icon"><EnvironmentOutlined /></div>
        <div>
          <Typography.Title level={4}>Trạng thái chia sẻ vị trí</Typography.Title>
          <Typography.Text type="secondary">Bạn chủ động bật/tắt việc gửi vị trí. Hệ thống không theo dõi khi bạn chưa bật.</Typography.Text>
        </div>
      </div>
      <Space wrap size="middle" className="gps-actions">
        <Button type="primary" size="large" icon={<PlayCircleOutlined />} onClick={startSharing} disabled={sharing}>Bắt đầu chia sẻ GPS</Button>
        <Button danger size="large" icon={<StopOutlined />} onClick={stopSharing} disabled={!sharing}>Dừng chia sẻ</Button>
      </Space>
      <div className="gps-privacy-note"><SafetyCertificateOutlined /> Vị trí được gắn với tài khoản Shipper đang đăng nhập. Backend lấy User ID từ JWT, không nhận ID do trình duyệt tự khai báo.</div>
    </Card>

    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Trạng thái Kafka" value={sendState === 'sent' ? 'Đã gửi' : sendState === 'sending' ? 'Đang gửi' : sendState === 'error' ? 'Lỗi' : 'Chờ bật'} valueStyle={{ fontSize: 20, color: sendState === 'sent' ? '#16a34a' : sendState === 'error' ? '#dc2626' : undefined }} prefix={<SendOutlined />} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Độ chính xác GPS" value={position ? Math.round(position.accuracy) : '—'} suffix={position ? 'm' : ''} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Vĩ độ" value={position ? position.latitude.toFixed(6) : '—'} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Kinh độ" value={position ? position.longitude.toFixed(6) : '—'} /></Card></Col>
    </Row>

    <Card className="content-card" title="Thông tin vị trí mới nhất">
      {position ? <div className="gps-detail-grid">
        <div><span>Latitude</span><strong>{position.latitude.toFixed(7)}</strong></div>
        <div><span>Longitude</span><strong>{position.longitude.toFixed(7)}</strong></div>
        <div><span>Tốc độ</span><strong>{position.speed === null ? 'Không có dữ liệu' : `${(position.speed * 3.6).toFixed(1)} km/h`}</strong></div>
        <div><span>Hướng di chuyển</span><strong>{position.heading === null ? 'Không có dữ liệu' : `${Math.round(position.heading)}°`}</strong></div>
        <div><span>Thời điểm lấy GPS</span><strong>{new Date(position.timestamp).toLocaleString('vi-VN')}</strong></div>
        <div><span>Gửi Kafka gần nhất</span><strong>{lastSent}</strong></div>
      </div> : <Typography.Text type="secondary">Chưa có tọa độ. Nhấn “Bắt đầu chia sẻ GPS” và cấp quyền định vị.</Typography.Text>}
    </Card>

    <Alert type="info" showIcon message="Lưu ý khi demo bằng laptop Windows" description="Laptop Windows có thể lấy vị trí ước lượng từ Wi-Fi hoặc dịch vụ định vị Windows; độ chính xác có thể thấp hơn điện thoại có GPS. Hãy bật Location services, cho phép trình duyệt truy cập vị trí và giữ trang này mở trong lúc demo." />
  </div>
}
