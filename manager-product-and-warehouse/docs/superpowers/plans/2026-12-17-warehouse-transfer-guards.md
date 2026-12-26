# Warehouse Transfer Route, Receipt & Handover Guards Plan

## Problem Summary
1. `ReceiveShipmentAtWarehouse` allows receiving a shipment into **any** warehouse whenever `pending_receive_warehouse_id == nil`, causing parcels to teleport between warehouses without any shipper handover and fabricating `COMPLETED` transfer legs.
2. `PlanShipmentRoute` can be triggered even when a parcel is `OUT_FOR_DELIVERY`, `DELIVERY_FAILED`, or already at its final `destination_warehouse_id`.
3. `HandoverAssignmentToWarehouse` allows handing over off-route when `next_warehouse_id != nil`, or handing over a parcel already at its final destination warehouse (when not `DELIVERY_FAILED`).
4. Frontend `ParcelsPage.tsx` keeps both "Tính tuyến trung chuyển" and "Tiếp nhận vào kho" clickable at almost any non-terminal state and populates all warehouses in the receive dropdown.

## Strict Real-World Guards

### 1. Backend (`manager-product-and-warehouse/internal/usecase/transfer_usecase.go`)
- **`ReceiveShipmentAtWarehouse`:**
  - Reject terminal statuses and `OUT_FOR_DELIVERY` (`apperror.ErrInvalidStatusTransition`).
  - Allowed ONLY in 2 cases:
    1. **Shipper handover pending (`s.PendingReceiveWarehouseID != nil`):** `req.WarehouseID` MUST equal `*s.PendingReceiveWarehouseID`.
    2. **Initial drop-off intake (`s.PendingReceiveWarehouseID == nil`):** ONLY when `current.Code == domain.ShipmentStatusCreated` AND `parcel.Shipment.PickupMethod == domain.PickupMethodDropOff`. `req.WarehouseID` MUST match the expected drop-off warehouse (`parcel.Shipment.DropOffWarehouseID` if non-nil, else `s.CurrentWarehouseID`).
  - All other cases when `s.PendingReceiveWarehouseID == nil` (including `HOME_PICKUP` without shipper handover, `IN_TRANSIT` parcel already at a warehouse, `DELIVERY_FAILED` without shipper handover) MUST return `apperror.ErrInvalidStatusTransition`.
  - Keep `checkStaffWarehouse` inside transaction (including idempotency replay).

- **`PlanShipmentRoute`:**
  - Allowed ONLY when `status.Code == domain.ShipmentStatusCreated || status.Code == domain.ShipmentStatusInTransit`.
  - Reject when `s.PendingReceiveWarehouseID != nil`.
  - Reject when already at final destination warehouse (`s.CurrentWarehouseID != nil && s.DestinationWarehouseID != nil && *s.CurrentWarehouseID == *s.DestinationWarehouseID && s.NextWarehouseID == nil`).
  - Return `apperror.ErrInvalidStatusTransition` otherwise.

- **`HandoverAssignmentToWarehouse`:**
  - Reject terminal statuses, `OUT_FOR_DELIVERY`, and when `s.PendingReceiveWarehouseID != nil`.
  - If `s.NextWarehouseID != nil`: default `req.WarehouseID == 0` to `*s.NextWarehouseID`; if `req.WarehouseID != *s.NextWarehouseID`, return `apperror.ErrInvalidStatusTransition`.
  - If `s.NextWarehouseID == nil && s.CurrentWarehouseID != nil && s.DestinationWarehouseID != nil && *s.CurrentWarehouseID == *s.DestinationWarehouseID && current.Code != domain.ShipmentStatusDeliveryFailed`: return `apperror.ErrInvalidStatusTransition` (parcel is already at destination warehouse — must proceed to last-mile delivery).
  - Reject handover to the same warehouse it is currently sitting in when `current.Code == domain.ShipmentStatusInTransit` (`s.CurrentWarehouseID != nil && target == *s.CurrentWarehouseID`).

- **Tests (`manager-product-and-warehouse/internal/usecase/transfer_handover_test.go`):**
  - Follow TDD: update/add unit tests covering every guard above (teleportation blocked, `HOME_PICKUP` direct receipt blocked, wrong `DROP_OFF` warehouse blocked, `PlanShipmentRoute` blocked at destination/`OUT_FOR_DELIVERY`/`DELIVERY_FAILED`, off-route handover blocked, `DELIVERY_FAILED` return handover allowed, idempotency replay preserved).

### 2. Frontend (`admin-service/frontend/src/pages/warehouse/`)
- **`transferRouting.ts`:**
  - Add `warehouseRouteActions(operation, pickupMethod, dropOffWarehouseId)` returning `{ canPlanRoute, canReceive, lockedReceiveWarehouseId, statusNote }`:
    - `canPlanRoute`: `['CREATED', 'IN_TRANSIT'].includes(operation.current_status) && operation.pending_receive_warehouse_id == null && !(operation.current_warehouse_id != null && operation.destination_warehouse_id != null && operation.current_warehouse_id === operation.destination_warehouse_id && operation.next_warehouse_id == null)`.
    - `canReceive`:
      - `operation.pending_receive_warehouse_id != null && !['DELIVERED', 'RETURNED', 'CANCELLED', 'OUT_FOR_DELIVERY'].includes(operation.current_status)` -> `canReceive: true, lockedReceiveWarehouseId: operation.pending_receive_warehouse_id`.
      - `operation.pending_receive_warehouse_id == null && operation.current_status === 'CREATED' && pickupMethod === 'DROP_OFF'` -> `canReceive: true, lockedReceiveWarehouseId: dropOffWarehouseId ?? operation.current_warehouse_id ?? null`.
      - Otherwise `canReceive: false, lockedReceiveWarehouseId: null`.
  - Update `shipperWarehouseActions` (backward-compatible optional params `currentWarehouseID`, `destinationWarehouseID`):
    - At final destination (`currentWarehouseID != null && destinationWarehouseID != null && currentWarehouseID === destinationWarehouseID && nextWarehouseID == null`), `PICKED_UP` allows `lastMile: true, handover: false`.
    - When `status === 'DELIVERY_FAILED' && pendingWarehouseID == null`, allow `handover: true, lastMile: false`.
- **`ParcelsPage.tsx`:**
  - Use `warehouseRouteActions` to guard "Tính tuyến trung chuyển" and "Tiếp nhận vào kho" buttons (disable/hide invalid actions and display concise Vietnamese status guidance).
  - In `ReceiveWarehouseDialog`, lock the warehouse select (`disabled={lockedReceiveWarehouseId != null}`) and preselect `lockedReceiveWarehouseId`.
- **`ShipperOrders.tsx`:**
  - In `WarehouseHandoverDialog`, lock the warehouse select (`disabled={order.next_warehouse_id != null}`) to `order.next_warehouse_id` when a route leg is planned.
  - Pass `current_warehouse_id` and `destination_warehouse_id` (if available on order) to `shipperWarehouseActions`.
- **Tests (`transferRouting.test.mjs`):**
  - Add thorough unit tests for `warehouseRouteActions` and updated `shipperWarehouseActions`.

## Verification
1. `go test ./...` in `manager-product-and-warehouse/`
2. `npm test` and `npm run build` in `admin-service/frontend/`
3. `node .gitnexus/run.cjs detect-changes`
4. Live UI verification via Chrome DevTools on the running DC-Post stack.
