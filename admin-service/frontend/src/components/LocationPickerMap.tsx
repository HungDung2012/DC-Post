import { useEffect, useRef, useState } from 'react'
import { Button, ConfigProvider, Input, Space, Tag, Typography } from 'antd'
import { divIcon } from 'leaflet'
import type { LatLngTuple } from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import {
  hanoi, nominatimReverseUrl, nominatimSearchUrl, normalizeNominatimResult,
  normalizeNominatimResults, osmAttribution, osmTiles, parseCoordinates,
} from './locationPicker'
import type { Coordinates, LocationResult } from './locationPicker'

type MapPin = {
  label: string
  latitude?: number | null
  longitude?: number | null
  color?: 'blue' | 'green' | 'orange'
  editable?: boolean
}

const colors = { blue: '#1d4ed8', green: '#047857', orange: '#b45309' }
const icons = {
  blue: makeIcon(colors.blue),
  green: makeIcon(colors.green),
  orange: makeIcon(colors.orange),
}

function makeIcon(color: string) {
  return divIcon({
    className: '',
    html: `<span style="display:block;width:20px;height:20px;border:3px solid white;border-radius:50%;background:${color};box-shadow:0 1px 5px #334155"></span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  })
}

function position(pin: Coordinates): LatLngTuple {
  return [pin.latitude, pin.longitude]
}

function MapView({ positions, onPinChange }: {
  positions: LatLngTuple[]
  onPinChange?: (pin: Coordinates) => void
}) {
  const map = useMap()
  useMapEvents({
    click(event) {
      const wrapped = event.latlng.wrap()
      const pin = roundedPin(wrapped.lat, wrapped.lng)
      if (pin) onPinChange?.(pin)
    },
  })
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  const viewKey = JSON.stringify(positions)
  useEffect(() => {
    const points: LatLngTuple[] = JSON.parse(viewKey)
    if (points.length > 1) map.fitBounds(points, { padding: [32, 32], maxZoom: 15 })
    else if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 13))
  }, [map, viewKey])
  return null
}

function LeafletSurface({ label, pins, onPinChange }: {
  label: string
  pins: MapPin[]
  onPinChange?: (pin: Coordinates) => void
}) {
  const [tilesFailed, setTilesFailed] = useState(false)
  const points = pins.flatMap(pin => {
    const coordinates = parseCoordinates(pin.latitude, pin.longitude)
    return coordinates ? [{ ...pin, ...coordinates }] : []
  })

  return <Space direction="vertical" size="small" style={{ width: '100%' }}>
    <div role="region" aria-label={label}>
      <MapContainer center={position(hanoi)} zoom={13} scrollWheelZoom={false}
        style={{ height: 280, width: '100%', borderRadius: 8, background: '#edf2f7', zIndex: 0 }}>
        <TileLayer url={osmTiles} attribution={osmAttribution} maxZoom={19}
          eventHandlers={{ tileerror: () => setTilesFailed(true) }} />
        <MapView positions={points.map(position)} onPinChange={onPinChange} />
        {points.map(point => <Marker key={point.label} position={position(point)}
          icon={icons[point.color ?? 'blue']} title={point.label} alt={point.label}
          draggable={point.editable && Boolean(onPinChange)}
          eventHandlers={{
            dragend: event => {
              const moved = event.target.getLatLng().wrap()
              const pin = roundedPin(moved.lat, moved.lng)
              if (point.editable && pin) onPinChange?.(pin)
            },
          }}>
          <Popup>{point.label}</Popup>
        </Marker>)}
      </MapContainer>
    </div>
    {tilesFailed && <Typography.Text type="secondary" role="status">
      Không tải được nền bản đồ. Thông tin địa chỉ và tọa độ vẫn có thể sử dụng.
    </Typography.Text>}
    {points.length > 0 && <Space wrap size={4}>
      {points.map(point => <Tag key={point.label} color={point.color ?? 'blue'}>
        {point.label} · {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
      </Tag>)}
    </Space>}
  </Space>
}

export function LocationOverviewMap({ label, pins }: { label: string; pins: MapPin[] }) {
  return pins.some(pin => parseCoordinates(pin.latitude, pin.longitude))
    ? <LeafletSurface label={label} pins={pins} />
    : null
}

const fallback = "Không tra cứu được trên bản đồ. Bạn vẫn có thể nhập địa chỉ và đặt ghim thủ công."
const geolocationFailure = "Không lấy được vị trí hiện tại. Bạn có thể chọn vị trí trực tiếp trên bản đồ."
const geocoder = import.meta.env.VITE_NOMINATIM_BASE_URL
const lookupCache = new Map<string, unknown>()
let lastLookup = 0

async function lookup(url: string, signal: AbortSignal): Promise<unknown> {
  if (lookupCache.has(url)) return lookupCache.get(url)
  if (Date.now() - lastLookup < 1000) throw new Error("Geocoding request limit")
  lastLookup = Date.now()
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    referrerPolicy: "strict-origin-when-cross-origin",
  })
  if (!response.ok) throw new Error("Geocoding unavailable")
  const result: unknown = await response.json()
  if (lookupCache.size >= 50) {
    const oldest = lookupCache.keys().next().value
    if (oldest) lookupCache.delete(oldest)
  }
  lookupCache.set(url, result)
  return result
}

function roundedPin(latitude: number, longitude: number): Coordinates | null {
  const pin = parseCoordinates(latitude, longitude)
  return pin && { latitude: Number(pin.latitude.toFixed(7)), longitude: Number(pin.longitude.toFixed(7)) }
}

function useLocationPicker(
  pin: Coordinates | null,
  onPinChange: (pin: Coordinates | null) => void,
  onAddressChange: (address: string) => void,
  addressLimit: number,
) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<LocationResult[]>([])
  const [hint, setHint] = useState("")
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const selection = useRef(0)
  const current = useRef({ onPinChange, onAddressChange })
  useEffect(() => {
    current.current = { onPinChange, onAddressChange }
  }, [onPinChange, onAddressChange])
  useEffect(() => () => {
    pending.current?.abort()
    selection.current++
  }, [])

  function selectPin(next: Coordinates | null) {
    selection.current++
    pending.current?.abort()
    setBusy(false)
    setHint("")
    setResults([])
    current.current.onPinChange(next)
  }

  function selectResult(result: LocationResult) {
    selectPin(roundedPin(result.latitude, result.longitude))
    current.current.onAddressChange(result.address.slice(0, addressLimit))
  }

  async function search(reverse = false) {
    if (reverse ? !pin : !query.trim()) return
    const request = new AbortController()
    selection.current++
    pending.current?.abort()
    pending.current = request
    setResults([])
    setHint("")
    setBusy(true)
    try {
      const url = reverse && pin ? nominatimReverseUrl(pin, geocoder) : nominatimSearchUrl(query, geocoder)
      const response = await lookup(url, request.signal)
      if (request.signal.aborted) return
      if (reverse) {
        const result = normalizeNominatimResult(response)
        if (result) current.current.onAddressChange(result.address.slice(0, addressLimit))
        else setHint("Chưa tìm thấy địa chỉ cho vị trí này. Vui lòng nhập địa chỉ thủ công.")
      } else {
        const matches = normalizeNominatimResults(response)
        setResults(matches)
        if (!matches.length) setHint("Không tìm thấy địa điểm. Bạn có thể nhập địa chỉ hoặc đặt ghim thủ công.")
      }
    } catch {
      if (!request.signal.aborted) setHint(fallback)
    } finally {
      if (pending.current === request && !request.signal.aborted) setBusy(false)
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setHint(geolocationFailure)
      return
    }
    const attempt = ++selection.current
    setHint("")
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (attempt !== selection.current) return
      const point = roundedPin(coords.latitude, coords.longitude)
      if (point) selectPin(point)
      else setHint(geolocationFailure)
    }, () => {
      if (attempt === selection.current) setHint(geolocationFailure)
    }, { timeout: 10000 })
  }

  return { query, setQuery, results, hint, busy, search, locate, selectResult, selectPin }
}

export function LocationPickerMap({ pin, onPinChange, onAddressChange }: {
  pin: Coordinates | null
  onPinChange: (pin: Coordinates | null) => void
  onAddressChange: (address: string) => void
}) {
  const picker = useLocationPicker(pin, onPinChange, onAddressChange, 255)
  const { componentDisabled } = ConfigProvider.useConfig()
  return <Space direction="vertical" size="small" style={{ width: '100%' }}>
    <Space.Compact style={{ width: '100%' }}>
      <Input value={picker.query} maxLength={255} aria-label="Địa điểm cần tìm"
        placeholder="Tên đường, phường/xã hoặc địa danh"
        onChange={event => picker.setQuery(event.target.value)}
        onPressEnter={event => {
          event.preventDefault()
          if (!picker.busy) void picker.search()
        }} />
      <Button htmlType="button" disabled={!picker.query.trim()} loading={picker.busy}
        onClick={() => void picker.search()}>Tìm trên bản đồ</Button>
    </Space.Compact>
    {picker.results.length > 0 && <ul style={{ margin: 0, paddingInlineStart: 20 }}>
      {picker.results.map(result => <li key={`${result.latitude},${result.longitude}:${result.address}`}>
        <Button type="link" htmlType="button" style={{ height: 'auto', whiteSpace: 'normal', textAlign: 'left' }}
          onClick={() => picker.selectResult(result)}>{result.address}</Button>
      </li>)}
    </ul>}
    <LeafletSurface label="Bản đồ vị trí kho" pins={[{ label: 'Vị trí kho', ...pin, editable: true }]}
      onPinChange={componentDisabled ? undefined : picker.selectPin} />
    <Space wrap>
      <Button htmlType="button" onClick={picker.locate}>Dùng vị trí hiện tại</Button>
      {pin && <>
        <Button htmlType="button" disabled={picker.busy} onClick={() => void picker.search(true)}>Lấy địa chỉ từ ghim</Button>
        <Button htmlType="button" type="text" onClick={() => picker.selectPin(null)}>Bỏ ghim</Button>
      </>}
    </Space>
    {picker.hint && <Typography.Text type="secondary" role="status">{picker.hint}</Typography.Text>}
  </Space>
}
