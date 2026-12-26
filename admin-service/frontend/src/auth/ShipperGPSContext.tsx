import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import axios from 'axios'
import api from '../api/client'
import { createGPSGate, shouldAutoShareGPS } from '../pages/gps'

export const autoSharingNote = 'Đang tự động chia sẻ vị trí vì bạn còn đơn đang giao'

type SendState = 'idle' | 'sending' | 'sent' | 'error'
type GPSContextValue = {
  autoSharing: boolean
  manualSharing: boolean
  sharing: boolean
  stopping: boolean
  stopFailed: boolean
  position: GeolocationPosition | null
  lastSent: string
  sendState: SendState
  error: string
  startSharing: () => void
  stopSharing: () => void
  pauseForLogout: () => Promise<void>
  syncDeliveringCount: (count: number) => void
  refreshDeliveringCount: (signal?: AbortSignal) => Promise<void>
}

const ShipperGPSContext = createContext<GPSContextValue | null>(null)

export function ShipperGPSProvider({ children }: { children: ReactNode }) {
  const [deliveringCount, setDeliveringCount] = useState<number | null>(null)
  const [manualSharing, setManualSharing] = useState(false)
  const [paused, setPaused] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [stopFailed, setStopFailed] = useState(false)
  const [position, setPosition] = useState<GeolocationPosition | null>(null)
  const [lastSent, setLastSent] = useState('Chưa cập nhật')
  const [sendState, setSendState] = useState<SendState>('idle')
  const [error, setError] = useState('')
  const countVersion = useRef(0)
  const clearWatch = useRef<() => void>()
  const pendingUpload = useRef<Promise<void>>()
  const pendingStop = useRef<Promise<void>>()
  const started = useRef(false)
  const autoSharing = (deliveringCount ?? 0) > 0
  const countKnown = deliveringCount !== null
  const wantsSharing = !paused && shouldAutoShareGPS(deliveringCount ?? 0, manualSharing)

  const syncDeliveringCount = useCallback((count: number) => {
    countVersion.current++
    setDeliveringCount(count)
  }, [])

  const refreshDeliveringCount = useCallback(async (signal?: AbortSignal) => {
    const version = ++countVersion.current
    try {
      const response = await api.get('/shipper/orders', { params: { status: 'DELIVERING', limit: 1 }, signal })
      const total = response.data.pagination?.total
      if (!signal?.aborted && countVersion.current === version && Number.isInteger(total) && total >= 0) {
        setDeliveringCount(total)
      }
    } catch {
      // A failed refresh leaves the last known delivery count in effect.
    }
  }, [])

  useEffect(() => {
    if (paused) return
    const controller = new AbortController()
    const poll = () => { void refreshDeliveringCount(controller.signal) }
    poll()
    const timer = window.setInterval(poll, 30_000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [paused, refreshDeliveringCount])

  const requestStop = useCallback(() => {
    if (pendingStop.current) return
    setStopping(true)
    setStopFailed(false)
    setError('')
    setSendState('idle')
    // Send the stop after the last submitted point reaches the server.
    pendingStop.current = Promise.resolve(pendingUpload.current).then(async () => {
      try {
        await api.post('/shipper/location/stop')
      } catch {
        setStopFailed(true)
        setError('Chưa thể dừng chia sẻ vị trí. Vui lòng thử lại sau.')
      } finally {
        pendingStop.current = undefined
        setStopping(false)
      }
    })
  }, [])

  useEffect(() => {
    if (!paused && !wantsSharing && (countKnown || started.current)) requestStop()
  }, [paused, wantsSharing, countKnown, requestStop])

  useEffect(() => {
    if (paused || wantsSharing || !stopFailed) return
    const retry = window.setTimeout(requestStop, 30_000)
    return () => window.clearTimeout(retry)
  }, [paused, wantsSharing, stopFailed, requestStop])

  useEffect(() => {
    if (!wantsSharing) {
      setSharing(false)
      return
    }
    started.current = true
    setError('')
    if (!window.isSecureContext || !navigator.geolocation) {
      setSendState('error')
      setError('Không thể định vị trên thiết bị này. Hãy mở trang bằng kết nối bảo mật và cho phép truy cập vị trí.')
      return
    }

    const geolocation = navigator.geolocation
    const gate = createGPSGate()
    let disposed = false
    const watchId = geolocation.watchPosition(async point => {
      if (disposed) return
      setPosition(point)
      const stop = pendingStop.current
      if (stop) await stop
      if (disposed || !gate.start(performance.now())) return

      setError('')
      setSendState('sending')
      const upload = api.post('/shipper/location', {
        latitude: point.coords.latitude,
        longitude: point.coords.longitude,
        accuracy_m: point.coords.accuracy,
        speed_mps: point.coords.speed,
        heading_deg: point.coords.heading,
        recorded_at: new Date(point.timestamp).toISOString(),
      }).then(() => {
        if (disposed) return
        setLastSent(new Date().toLocaleTimeString('vi-VN'))
        setSendState('sent')
      }).catch((cause: unknown) => {
        if (disposed) return
        const detail = axios.isAxiosError(cause) ? cause.response?.data?.message : undefined
        setError(detail || 'Chưa thể cập nhật vị trí lúc này. Vui lòng thử lại sau.')
        setSendState('error')
      }).finally(() => {
        gate.finish()
        if (pendingUpload.current === upload) pendingUpload.current = undefined
      })
      pendingUpload.current = upload
    }, failure => {
      if (disposed) return
      setError(failure.code === 1
        ? 'Bạn chưa cấp quyền định vị. Hãy cho phép truy cập vị trí để tiếp tục chia sẻ.'
        : 'Chưa lấy được vị trí. Hãy kiểm tra cài đặt định vị trên thiết bị.')
      setSendState('error')
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 })

    setSharing(true)
    const clear = () => {
      if (disposed) return
      disposed = true
      geolocation.clearWatch(watchId)
      clearWatch.current = undefined
    }
    clearWatch.current = clear
    return clear
  }, [wantsSharing])

  const stopSharing = () => {
    if (autoSharing) return
    if (manualSharing) setManualSharing(false)
    else requestStop()
  }

  const pauseForLogout = async () => {
    clearWatch.current?.()
    setPaused(true)
    await Promise.all([pendingUpload.current, pendingStop.current])
  }

  return <ShipperGPSContext.Provider value={{
    autoSharing, manualSharing, sharing, stopping, stopFailed, position, lastSent, sendState, error,
    startSharing: () => setManualSharing(true), stopSharing, pauseForLogout, syncDeliveringCount, refreshDeliveringCount,
  }}>{children}</ShipperGPSContext.Provider>
}

export function useShipperGPS() {
  const value = useContext(ShipperGPSContext)
  if (!value) throw new Error('Thiếu thông tin chia sẻ vị trí')
  return value
}
