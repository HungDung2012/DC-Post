import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Col, Empty, Row, Space, Spin, Statistic, Tag, Typography } from 'antd'
import { EnvironmentOutlined, ReloadOutlined, WifiOutlined, DisconnectOutlined } from '@ant-design/icons'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import * as L from 'leaflet'
import { Link } from 'react-router-dom'
import api from '../api/client'
import { mergeLocations, reconcileLocationSnapshot, removeLocation } from './gps'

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
  const snapshotUpdates = useRef<((current: TrackingLocation[]) => TrackingLocation[])[] | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 10000)
    return () => window.clearInterval(timer)
  }, [])

  const loadLocations = useCallback(async (quiet = false) => {
    const updates: NonNullable<typeof snapshotUpdates.current> = []
    snapshotUpdates.current = updates
    if (!quiet) setRefreshing(true)
    try {
      const response = await api.get('/admin/tracking/locations')
      if (snapshotUpdates.current !== updates) return
      const snapshot = (response.data.data || []) as TrackingLocation[]
      setLocations(current => updates.reduce((locations, update) => update(locations), reconcileLocationSnapshot(current, snapshot)))
      setError('')
    } catch (requestError: any) {
      if (snapshotUpdates.current === updates) setError(requestError.response?.data?.message || 'Không tải được vị trí Shipper')
    } finally {
      if (snapshotUpdates.current === updates) {
        snapshotUpdates.current = null
        setLoading(false)
        setRefreshing(false)
      }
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
        socket.onopen = () => {
          if (disposed) return
          setSocketState('connected')
        }
        socket.onmessage = event => {
          if (disposed) return
          try {
            const location = JSON.parse(event.data) as TrackingLocation & { user_id?: number; event?: string }
            if (location.event === 'tracking.ready') {
              // Start recovery after the server has registered this socket.
              void loadLocations(true)
              return
            }
            const id = location.shipper_user_id || location.user_id
            if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return
            const update = location.event === 'shipper.location.stopped'
              ? (current: TrackingLocation[]) => removeLocation(current, id)
              : (current: TrackingLocation[]) => mergeLocations(current, [{ ...location, shipper_user_id: id }])
            snapshotUpdates.current?.push(update)
            setLocations(update)
          } catch { /* Ignore malformed location messages. */ }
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
    const snapshotTimer = window.setInterval(() => { void loadLocations(true) }, 15_000)
    return () => {
      disposed = true
      snapshotUpdates.current = null
      window.clearInterval(snapshotTimer)
      if (retryTimer) window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [loadLocations])

  const center: [number, number] = locations.length ? [locations[0].latitude, locations[0].longitude] : [21.0285, 105.8542]

  return <div className="page-stack">
    <div className="page-heading tracking-page-heading">
      <div>
        <Typography.Title level={2}>Theo dõi vị trí Shipper</Typography.Title>
        <Typography.Text type="secondary">Xem vị trí mới nhất của nhân viên vận chuyển đang chia sẻ.</Typography.Text>
      </div>
      <Space wrap>
        <Link to="/parcel-assignment">Mở trang Phân công kiện hàng</Link>
        <Tag color={socketState === 'connected' ? 'success' : socketState === 'connecting' ? 'processing' : 'warning'} icon={socketState === 'connected' ? <WifiOutlined /> : <DisconnectOutlined />}>{socketState === 'connected' ? 'Đang kết nối trực tiếp' : socketState === 'connecting' ? 'Đang kết nối' : 'Mất kết nối trực tiếp'}</Tag>
        <Button icon={<ReloadOutlined />} onClick={() => void loadLocations()} loading={refreshing}>Làm mới</Button>
      </Space>
    </div>

    {error && <Alert type="error" showIcon message={error} />}

    <Row gutter={[14, 14]}>
      <Col xs={24} md={8}><Card className="stat-card"><Statistic title="Shipper đang hoạt động" value={locations.length} prefix={<EnvironmentOutlined />} /></Card></Col>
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
        {!locations.length && <div className="tracking-map-empty"><Empty description="Chưa có nhân viên vận chuyển đang chia sẻ vị trí." /></div>}
      </div>}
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
