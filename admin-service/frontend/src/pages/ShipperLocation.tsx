import { Alert, Button, Card, Col, Row, Space, Statistic, Tag, Typography } from 'antd'
import { EnvironmentOutlined, PlayCircleOutlined, StopOutlined, SendOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { autoSharingNote, useShipperGPS } from '../auth/ShipperGPSContext'

export default function ShipperLocation() {
  const { autoSharing, manualSharing, sharing, stopping, stopFailed, position, lastSent, sendState, error, startSharing, stopSharing } = useShipperGPS()
  const coords = position?.coords

  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Chia sẻ vị trí GPS</Typography.Title>
        <Typography.Text type="secondary">Chia sẻ vị trí để bộ phận điều phối theo dõi hành trình giao hàng.</Typography.Text>
      </div>
      <Tag color={sendState === 'error' ? 'warning' : sharing ? 'success' : 'default'}>
        {sendState === 'error' ? 'Cần kiểm tra định vị' : autoSharing ? 'Tự động chia sẻ vị trí' : sharing ? 'Đang chia sẻ' : 'Đang tắt'}
      </Tag>
    </div>

    {error && <Alert type="error" showIcon message={error} />}

    <Card bordered={false} className="gps-control-card">
      <div className="gps-control-heading">
        <div className="gps-control-icon"><EnvironmentOutlined /></div>
        <div>
          <Typography.Title level={4}>Trạng thái chia sẻ vị trí</Typography.Title>
          <Typography.Text type="secondary">{autoSharing ? autoSharingNote : 'Bạn có thể bật hoặc dừng chia sẻ vị trí khi không có đơn đang giao.'}</Typography.Text>
        </div>
      </div>
      <Space wrap size="middle" className="gps-actions">
        <Button type="primary" size="large" icon={<PlayCircleOutlined />} onClick={startSharing} disabled={autoSharing || manualSharing || stopping}>Bắt đầu chia sẻ GPS</Button>
        <Button danger size="large" icon={<StopOutlined />} onClick={stopSharing} loading={stopping} disabled={autoSharing || (!manualSharing && !stopFailed)}>Dừng chia sẻ</Button>
      </Space>
      <div className="gps-privacy-note"><SafetyCertificateOutlined /> Vị trí chỉ được gắn với tài khoản nhân viên vận chuyển đang đăng nhập.</div>
    </Card>

    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Trạng thái cập nhật" value={sendState === 'sent' ? 'Đã cập nhật' : sendState === 'sending' ? 'Đang cập nhật' : sendState === 'error' ? 'Cần kiểm tra' : 'Chưa cập nhật'} valueStyle={{ fontSize: 20, color: sendState === 'sent' ? '#16a34a' : sendState === 'error' ? '#dc2626' : undefined }} prefix={<SendOutlined />} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Độ chính xác GPS" value={coords ? Math.round(coords.accuracy) : '—'} suffix={coords ? 'm' : ''} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Vĩ độ" value={coords ? coords.latitude.toFixed(6) : '—'} /></Card></Col>
      <Col xs={24} sm={12} xl={6}><Card className="stat-card"><Statistic title="Kinh độ" value={coords ? coords.longitude.toFixed(6) : '—'} /></Card></Col>
    </Row>

    <Card className="content-card" title="Thông tin vị trí mới nhất">
      {position ? <div className="gps-detail-grid">
        <div><span>Vĩ độ</span><strong>{position.coords.latitude.toFixed(7)}</strong></div>
        <div><span>Kinh độ</span><strong>{position.coords.longitude.toFixed(7)}</strong></div>
        <div><span>Tốc độ</span><strong>{position.coords.speed === null ? 'Không có dữ liệu' : `${(position.coords.speed * 3.6).toFixed(1)} km/h`}</strong></div>
        <div><span>Hướng di chuyển</span><strong>{position.coords.heading === null ? 'Không có dữ liệu' : `${Math.round(position.coords.heading)}°`}</strong></div>
        <div><span>Thời điểm lấy GPS</span><strong>{new Date(position.timestamp).toLocaleString('vi-VN')}</strong></div>
        <div><span>Cập nhật gần nhất</span><strong>{lastSent}</strong></div>
      </div> : <Typography.Text type="secondary">Chưa có vị trí. Hãy cấp quyền định vị để chia sẻ.</Typography.Text>}
    </Card>

  </div>
}
