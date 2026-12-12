import type { AxiosInstance } from 'axios'

export async function respondToShipperOffer(
  client: Pick<AxiosInstance, 'post'>, shipmentID: number, action: 'accept' | 'decline', reason?: string,
) {
  const body = action === 'decline' ? { reason: reason?.trim() || undefined } : undefined
  const response = await client.post<{ message: string }>(`/shipper/orders/${shipmentID}/${action}`, body)
  return response.data.message
}
