import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Empty, Row, Space, Spin, Statistic, Tag, Typography } from 'antd'
import { EnvironmentOutlined, ReloadOutlined, WifiOutlined, DisconnectOutlined } from '@ant-design/icons'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import * as L from 'leaflet'
import api from '../api/client'

type TrackingLocation = {
  shipper_user_id: number
  shipper_name: string
  vehicle_plate: string
  area: string
  latitude: number
  longitude: number
  accuracy_m?: number
  speed_mps?: number
  heading_deg?: number
  recorded_at: string
  received_at: string
}

const truckIcon = L.divIcon({
  className: 'gps-truck-icon-wrap',
  html: '<div class="gps-truck-icon">🚚</div>',
  iconSize: [42, 42],
  iconAnchor: [21, 21]
})

function FitMapToShippers({ locations }: { locations: TrackingLocation[] }) {
  const map = useMap()
  const ids = locations.map(item => item.shipper_user_id).sort().join(',')
  useEffect(() => {
    if (!locations.length) return
    const points = locations.map(item => [item.latitude, item.longitude] as [number, number])
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 14), { animate: true })
    else map.fitBounds(L.latLngBounds(points), { padding: [42, 42], maxZoom: 15, animate: true })
  }, [ids, map])
  return null
}

function timeLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Không rõ' : date.toLocaleString('vi-VN')
}

function isStale(value: string, now = Date.now()) {
  const time = new Date(value).getTime()
  return !Number.isFinite(time) || now - time > 60_000
}

export default function TrackingMap() {
  const [locations, setLocations] = useState<TrackingLocation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [socketState, setSocketState] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')
  const [refreshing, setRefreshing] = useState(false)
  const [clock, setClock] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 10000)
    return () => window.clearInterval(timer)
  }, [])

  const loadLocations = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true)
    try {
      const response = await api.get('/admin/tracking/locations')
      const snapshot = (response.data.data || []) as TrackingLocation[]
      setLocations(current => {
        const merged = new Map<number, TrackingLocation>()
        for (const item of snapshot) merged.set(item.shipper_user_id, item)
        for (const item of current) {
          const previous = merged.get(item.shipper_user_id)
          if (!previous || new Date(item.received_at).getTime() > new Date(previous.received_at).getTime()) {
            merged.set(item.shipper_user_id, item)
          }
        }
        return Array.from(merged.values()).sort((a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime())
      })
      setError('')
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Không tải được vị trí Shipper')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let socket: WebSocket | null = null
    let retryTimer: number | undefined

    const connect = async () => {
      try {
        const response = await api.post('/admin/tracking/ws-ticket')
        if (disposed) return
        const apiBase = String(api.defaults.baseURL || '').replace(/\/$/, '')
        const wsBase = apiBase.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')
        socket = new WebSocket(`${wsBase}/admin/tracking/ws?ticket=${encodeURIComponent(response.data.ticket)}`)
        socket.onopen = () => { if (!disposed) setSocketState('connected') }
        socket.onmessage = event => {
          try {
            const location = JSON.parse(event.data) as TrackingLocation & { user_id?: number }
            const id = location.shipper_user_id || location.user_id
            if (!id) return
            const normalized = { ...location, shipper_user_id: id }
            setLocations(current => [normalized, ...current.filter(item => item.shipper_user_id !== id)])
          } catch { /* Ignore malformed WebSocket messages. */ }
        }
        socket.onerror = () => { if (!disposed) setSocketState('disconnected') }
        socket.onclose = () => {
          if (disposed) return
          setSocketState('disconnected')
          retryTimer = window.setTimeout(() => { void connect() }, 3000)
        }
      } catch {
        if (disposed) return
        setSocketState('disconnected')
        retryTimer = window.setTimeout(() => { void connect() }, 5000)
      }
    }

    void loadLocations(true)
    void connect()
    return () => {
      disposed = true
      if (retryTimer) window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [loadLocations])

  const activeCount = useMemo(() => locations.filter(item => !isStale(item.received_at, clock)).length, [locations, clock])
  const center: [number, number] = locations.length ? [locations[0].latitude, locations[0].longitude] : [21.0285, 105.8542]

  return <div className="page-stack">
    <div className="page-heading tracking-page-heading">
      <div>
        <span className="section-kicker">BẢN ĐỒ GIÁM SÁT</span>
        <Typography.Title level={2}>Theo dõi vận đơn theo thời gian thực</Typography.Title>
        <Typography.Text type="secondary">Vị trí Shipper được gửi qua Kafka và cập nhật trên bản đồ bằng WebSocket.</Typography.Text>
      </div>
      <Space wrap>
        <Tag color={socketState === 'connected' ? 'success' : socketState === 'connecting' ? 'processing' : 'warning'} icon={socketState === 'connected' ? <WifiOutlined /> : <DisconnectOutlined />}>{socketState === 'connected' ? 'Đang kết nối trực tiếp' : socketState === 'connecting' ? 'Đang kết nối' : 'Mất kết nối trực tiếp'}</Tag>
        <Button icon={<ReloadOutlined />} onClick={() => void loadLocations()} loading={refreshing}>Làm mới</Button>
      </Space>
    </div>

    {error && <Alert type="error" showIcon message={error} />}

    <Row gutter={[14, 14]}>
      <Col xs={12} md={8}><Card className="stat-card"><Statistic title="Shipper đã gửi GPS" value={locations.length} prefix={<EnvironmentOutlined />} /></Card></Col>
      <Col xs={12} md={8}><Card className="stat-card"><Statistic title="Vị trí mới trong 60 giây" value={activeCount} valueStyle={{ color: '#16a34a' }} /></Card></Col>
      <Col xs={24} md={8}><Card className="stat-card"><Statistic title="Kênh truyền dữ liệu" value="Kafka + WebSocket" valueStyle={{ fontSize: 19 }} /></Card></Col>
    </Row>

    <Card bordered={false} className="tracking-map-card" title={<Space><EnvironmentOutlined /> Bản đồ vị trí nhân viên vận chuyển</Space>}>
      {loading ? <div className="loading-panel"><Spin size="large" /></div> : <div className="tracking-map-frame">
        <MapContainer center={center} zoom={12} scrollWheelZoom className="tracking-leaflet-map">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <FitMapToShippers locations={locations} />
          {locations.map(location => <Marker key={location.shipper_user_id} position={[location.latitude, location.longitude] as [number, number]} icon={truckIcon}>
            <Popup>
              <div className="tracking-popup">
                <strong>{location.shipper_name || `Shipper #${location.shipper_user_id}`}</strong>
                <div>Biển số: {location.vehicle_plate || 'Chưa cập nhật'}</div>
                <div>Khu vực: {location.area || 'Chưa cập nhật'}</div>
                <div>GPS: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</div>
                <div>Độ chính xác: {location.accuracy_m == null ? '—' : `${Math.round(location.accuracy_m)} m`}</div>
                <div>Cập nhật: {timeLabel(location.received_at)}</div>
              </div>
            </Popup>
          </Marker>)}
        </MapContainer>
        {!locations.length && <div className="tracking-map-empty"><Empty description="Chưa có Shipper gửi GPS. Hãy đăng nhập Shipper trên laptop và bật Chia sẻ vị trí GPS." /></div>}
      </div>}
      <div className="tracking-map-attribution-note">Bản đồ nền OpenStreetMap cần kết nối Internet để tải bản đồ. Dữ liệu GPS, Kafka, Backend và Frontend vẫn chạy local trong mạng Wi-Fi.</div>
    </Card>

    <Card bordered={false} className="table-card" title="Danh sách vị trí Shipper mới nhất">
      {!locations.length ? <Empty description="Chưa nhận được dữ liệu vị trí" /> : <div className="tracking-shipper-list">
        {locations.map(location => {
          const stale = isStale(location.received_at, clock)
          return <div className="tracking-shipper-row" key={location.shipper_user_id}>
            <div className="tracking-shipper-avatar"><EnvironmentOutlined /></div>
            <div className="tracking-shipper-info">
              <strong>{location.shipper_name || `Shipper #${location.shipper_user_id}`}</strong>
              <span>{location.vehicle_plate || 'Chưa có biển số'} · {location.area || 'Chưa có khu vực'}</span>
              <small>{location.latitude.toFixed(6)}, {location.longitude.toFixed(6)} · {timeLabel(location.received_at)}</small>
            </div>
            <Tag color={stale ? 'default' : 'success'}>{stale ? 'Vị trí cũ' : 'Vừa cập nhật'}</Tag>
          </div>
        })}
      </div>}
    </Card>
  </div>
}
