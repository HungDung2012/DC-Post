import { RefreshCw, Search } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { useAuth } from '../context/AuthContext'
import type { CustomerParcel } from '../types/api'
import { cell, codeText, currencyFormat, DataState, dateFormat, numericCell, pageSize, Pagination, panel, PermissionNotice, rowAction, secondaryButton, Table, useResource } from './pageSupport'

function ParcelStatus({ parcel }: { parcel: CustomerParcel }) {
  return parcel.operation ? <Badge status={parcel.operation.current_status} />
    : <Badge status="AWAITING_RECEPTION" label="Chờ tiếp nhận" />
}

function ParcelDetail({ trackingCode, onClose }: { trackingCode: string; onClose: () => void }) {
  const { api } = useAuth()
  const [revision, setRevision] = useState(0)
  const load = useCallback(async () => (await api.getCustomerParcel(trackingCode)).data, [api, trackingCode, revision])
  const detail = useResource(load)
  const shipment = detail.data?.customer.shipment
  return <Modal title={'Đơn gửi ' + trackingCode} open onClose={onClose}>
    <DataState {...detail} empty="Không có thông tin đơn gửi." retry={() => setRevision((v) => v + 1)}>
      {shipment && detail.data && <div className="grid gap-5 text-sm text-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={codeText}>{shipment.trackingCode}</span>
          <ParcelStatus parcel={detail.data} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {([['Người gửi', shipment.sender], ['Người nhận', shipment.recipient]] as const).map(([label, contact]) =>
            <section key={label} className="grid gap-1 rounded-lg bg-slate-50 p-3">
              <h3 className="font-semibold text-slate-900">{label}</h3>
              <p>{contact.name}</p><p>{contact.phone}</p><p>{contact.address}</p>
            </section>)}
        </div>
        <section>
          <h3 className="mb-2 font-semibold text-slate-900">Hàng khai báo</h3>
          <Table label="Hàng khai báo" headers={['Tên hàng', 'Loại hàng', { label: 'Số lượng', numeric: true }, { label: 'Giá trị khai báo', numeric: true }]}>
            {shipment.items.map((item) => <tr key={item.itemId}>
              <td className={cell}>{item.name}{item.note && <p className="text-xs text-slate-500">{item.note}</p>}</td>
              <td className={cell}>{item.category}</td><td className={numericCell}>{item.quantity}</td>
              <td className={numericCell}>{currencyFormat.format(item.declaredValue)}</td>
            </tr>)}
          </Table>
        </section>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-slate-500">Khối lượng / kích thước</dt><dd>{shipment.parcel.weightKg} kg · {shipment.parcel.lengthCm} × {shipment.parcel.widthCm} × {shipment.parcel.heightCm} cm</dd></div>
          <div><dt className="text-slate-500">Ngày tạo</dt><dd>{dateFormat.format(new Date(shipment.createdAt))}</dd></div>
          <div><dt className="text-slate-500">Phí vận chuyển</dt><dd className="font-semibold text-slate-900">{currencyFormat.format(shipment.shippingFee)}</dd></div>
          <div><dt className="text-slate-500">Hình thức thanh toán</dt><dd>{shipment.paymentMethod}</dd></div>
          <div><dt className="text-slate-500">Nhận hàng</dt><dd>{shipment.pickupMethod === 'HOME_PICKUP' ? 'Lấy hàng tại nhà' : 'Gửi tại bưu cục'}{shipment.dropOffWarehouseId != null && ' · Kho #' + shipment.dropOffWarehouseId}</dd></div>
          <div><dt className="text-slate-500">Kho hiện tại</dt><dd>{detail.data.operation?.current_warehouse_id != null ? '#' + detail.data.operation.current_warehouse_id : '—'}</dd></div>
          <div><dt className="text-slate-500">Nhân viên giao hàng</dt><dd>{detail.data.operation?.shipper_id != null ? '#' + detail.data.operation.shipper_id : 'Chưa phân công'}</dd></div>
          {shipment.note && <div><dt className="text-slate-500">Ghi chú</dt><dd>{shipment.note}</dd></div>}
          {shipment.cancelReason && <div><dt className="text-slate-500">Lý do hủy</dt><dd>{shipment.cancelReason}</dd></div>}
        </dl>
        <a href={'#van-don?code=' + encodeURIComponent(shipment.trackingCode)} className={secondaryButton} onClick={onClose}>Xem hành trình vận đơn</a>
      </div>}
    </DataState>
  </Modal>
}

export function OrdersPage() {
  const { claims } = useAuth()
  return claims?.role === 'ADMIN' || claims?.role === 'STAFF' ? <ParcelOrders /> : <PermissionNotice resource="đơn gửi" />
}

function ParcelOrders() {
  const { api } = useAuth()
  const [page, setPage] = useState(1)
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<string>()
  const load = useCallback(async () => (await api.listCustomerParcels({ page, limit: pageSize, q: search })).data, [api, page, search, revision])
  const result = useResource(load)
  const pagination = result.data?.pagination
  return <div className="grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-slate-900">Đơn gửi Customer</h1>
      <button type="button" className={secondaryButton} onClick={() => setRevision((v) => v + 1)}><RefreshCw size={16} aria-hidden="true" /> Làm mới</button>
    </div>
    <section className={panel}>
      <form className="flex flex-wrap items-end gap-3 p-4" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(input.trim()); setRevision((v) => v + 1) }}>
        <label className="flex-1 text-sm font-medium text-slate-700">Tìm đơn gửi
          <input className="field" type="search" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Mã vận đơn, tên hoặc số điện thoại" />
        </label>
        <button type="submit" className="primary-button inline-flex items-center gap-2"><Search size={16} aria-hidden="true" /> Tìm kiếm</button>
      </form>
      <DataState {...result} empty="Chưa có đơn gửi phù hợp." retry={() => setRevision((v) => v + 1)}>
        {!!result.data?.items.length && <Table label="Đơn gửi Customer" headers={['Mã vận đơn', 'Người gửi', 'Người nhận', 'Trạng thái', { label: 'Phí vận chuyển', numeric: true }, 'Ngày tạo']}>
          {result.data.items.map((item) => {
            const shipment = item.customer.shipment
            return <tr key={shipment.trackingCode}>
              <td className={cell}><button type="button" className={rowAction + ' font-mono'} onClick={() => setSelected(shipment.trackingCode)}>{shipment.trackingCode}</button></td>
              <td className={cell}>{shipment.sender.name}<p className="text-xs text-slate-500">{shipment.sender.phone}</p></td>
              <td className={cell}>{shipment.recipient.name}<p className="text-xs text-slate-500">{shipment.recipient.phone}</p></td>
              <td className={cell}><ParcelStatus parcel={item} /></td>
              <td className={numericCell}>{currencyFormat.format(shipment.shippingFee)}</td>
              <td className={cell + ' whitespace-nowrap'}>{dateFormat.format(new Date(shipment.createdAt))}</td>
            </tr>
          })}
        </Table>}
      </DataState>
      <Pagination meta={pagination && { page: pagination.page, limit: pagination.limit, total_items: pagination.total, total_pages: Math.ceil(pagination.total / pagination.limit) }} onPage={setPage} />
    </section>
    {selected && <ParcelDetail trackingCode={selected} onClose={() => setSelected(undefined)} />}
  </div>
}
