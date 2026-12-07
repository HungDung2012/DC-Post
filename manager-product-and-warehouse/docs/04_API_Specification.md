# TÀI LIỆU ĐẶC TẢ GIAO DIỆN LẬP TRÌNH ỨNG DỤNG (API SPECIFICATION)
## Microservice: Quản Lý Đơn Hàng & Quản Lý Kho (`manager-product-and-warehouse`)

---

## 1. Quy Ước Chung (API Conventions)

* **Base URL:** `/api/v1`
* **Pagination:** list endpoints default to `page=1`, `limit=20`; `limit` must be between `1` and `100`. Requests above `100`, negative values, and overflowing offsets return HTTP `400` (`ERR_INVALID_REQUEST`). A query value of `0` uses the default.
* **Định dạng dữ liệu:** `application/json; charset=utf-8`
* **Xác thực (Authentication):** Các API nghiệp vụ sử dụng JWT Bearer Token. Nhóm `/public` truy cập trực tiếp. Nhóm `/internal` dùng `X-API-Key` theo mục 5.
  ```http
  Authorization: Bearer <access_token>
  ```
* **Cấu trúc Response Thành công chuẩn:**
  ```json
  {
    "success": true,
    "message": "Mô tả kết quả xử lý",
    "data": { ... },
    "meta": {
      "page": 1,
      "limit": 20,
      "total_items": 125,
      "total_pages": 7
    }
  }
  ```
* **Cấu trúc Response Lỗi chuẩn:**
  ```json
  {
    "success": false,
    "error": {
      "code": "ERR_INSUFFICIENT_STOCK",
      "message": "Số lượng hàng tồn kho khả dụng không đủ cho sản phẩm PRD-001",
      "details": {
        "product_id": 12,
        "requested": 10,
        "available": 4
      }
    }
  }
  ```

---

## 2. Đặc Tả Chi Tiết API: UC01 - Quản Lý Đơn Hàng (Order, Payment, Refund, Shipment)

### 2.1. Tạo đơn hàng mới (Kèm giữ chỗ tồn kho & khởi tạo thanh toán)
* **Endpoint:** `POST /api/v1/orders`
* **Quyền truy cập:** `CUSTOMER`, `STAFF`, `ADMIN`
* **Mô tả:** Khách hàng tự đặt đơn hoặc Nhân viên bưu cục tạo đơn tại quầy. Hệ thống kiểm tra tồn kho khả dụng (`quantity - reserved_quantity`), giữ chỗ tồn kho (`RESERVE`), tạo đơn hàng (`orders`, `order_items`), lưu lịch sử trạng thái (`order_status_history`) và tạo bản ghi thanh toán (`payments`).

#### Request Body:
```json
{
  "custom_id": 105,
  "warehouse_id": 1,
  "payment_method": "COD",
  "items": [
    {
      "product_id": 12,
      "quantity": 2
    },
    {
      "product_id": 15,
      "quantity": 1
    }
  ]
}
```
*(Lưu ý: Nếu người gọi là `CUSTOMER`, hệ thống tự lấy `custom_id` từ JWT Token; nếu là `STAFF`, hệ thống lấy `custom_id` từ body).*

#### Response `201 Created`:
```json
{
  "success": true,
  "message": "Tạo đơn hàng thành công",
  "data": {
    "order_id": 501,
    "order_code": "ORD-20261124-0501",
    "custom_id": 105,
    "warehouse_id": 1,
    "status": {
      "status_id": 1,
      "status_code": "PENDING",
      "status_name": "Chờ xác nhận"
    },
    "total_amount": 450000.00,
    "payment_method": "COD",
    "created_at": "2026-11-24T01:00:00Z",
    "items": [
      {
        "order_item_id": 901,
        "product_id": 12,
        "item_name": "Thùng carton tiêu chuẩn loại A",
        "quantity": 2,
        "unit_price": 150000.00
      },
      {
        "order_item_id": 902,
        "product_id": 15,
        "item_name": "Túi chống sốc cao cấp",
        "quantity": 1,
        "unit_price": 150000.00
      }
    ],
    "payment": {
      "payment_id": 301,
      "amount": 450000.00,
      "payment_method": "COD",
      "payment_status": "PENDING",
      "transaction_code": null,
      "paid_at": null
    }
  }
}
```

---

### 2.2. Lấy danh sách đơn hàng (Tìm kiếm & Phân trang)
* **Endpoint:** `GET /api/v1/orders`
* **Quyền truy cập:** `CUSTOMER` (chỉ thấy đơn của chính mình), `STAFF`, `ADMIN`
* **Query Parameters:**
  - `page` (int, default `1`), `limit` (int, default `20`)
  - `status_code` (string, optional): `PENDING`, `CONFIRMED`, `PROCESSING`, `SHIPPING`, `DELIVERED`, `CANCELLED`
  - `order_code` (string, optional): Tìm theo mã đơn hàng
  - `custom_id` (int, optional - dành cho `STAFF`/`ADMIN`)
  - `from_date`, `to_date` (YYYY-MM-DD, optional)

---

### 2.3. Xem chi tiết đơn hàng & Trạng thái hiện tại
* **Endpoint:** `GET /api/v1/orders/:order_id`
* **Quyền truy cập:** `CUSTOMER`, `STAFF`, `ADMIN`
* **Mô tả:** Trả về toàn bộ thông tin đơn hàng, danh sách sản phẩm (`order_items`), thông tin thanh toán (`payments`), hoàn tiền (`refunds` nếu có), danh sách vận đơn (`shipments`) và lịch sử trạng thái (`order_status_history`).

---

### 2.4. Cập nhật trạng thái đơn hàng (Quản lý trạng thái đơn hàng)
* **Endpoint:** `PATCH /api/v1/orders/:order_id/status`
* **Quyền truy cập:** `STAFF` (được phân công tại `order.warehouse_id`), `ADMIN`
* **Mô tả:** Chuyển trạng thái duyệt đơn theo State Machine (`PENDING -> CONFIRMED -> PROCESSING`) và tự động ghi vết vào `order_status_history`.
  - *(Lưu ý: Cấm gọi API này để chuyển sang `SHIPPING`, `DELIVERED`, `RETURNED` hoặc `CANCELLED` — trả về `422 ERR_INVALID_STATUS_TRANSITION` và bắt buộc dùng đúng endpoint chuyên biệt để đảm bảo đồng bộ kho/vận đơn/hoàn tiền).*

#### Request Body:
```json
{
  "new_status_code": "CONFIRMED"
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Cập nhật trạng thái đơn hàng thành công",
  "data": {
    "order_id": 501,
    "order_code": "ORD-20261124-0501",
    "old_status_code": "PENDING",
    "new_status_code": "CONFIRMED",
    "changed_by": 22,
    "change_at": "2026-11-24T01:15:00Z"
  }
}
```

---

### 2.5. Xem lịch sử thay đổi trạng thái đơn hàng
* **Endpoint:** `GET /api/v1/orders/:order_id/status-history`
* **Quyền truy cập:** `CUSTOMER`, `STAFF`, `ADMIN`
* **Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "history_id": 1,
      "order_id": 501,
      "old_status": null,
      "new_status": { "status_id": 1, "status_code": "PENDING", "status_name": "Chờ xác nhận" },
      "changed_by": 105,
      "change_at": "2026-11-24T01:00:00Z"
    },
    {
      "history_id": 2,
      "order_id": 501,
      "old_status": { "status_id": 1, "status_code": "PENDING", "status_name": "Chờ xác nhận" },
      "new_status": { "status_id": 2, "status_code": "CONFIRMED", "status_name": "Đã xác nhận" },
      "changed_by": 22,
      "change_at": "2026-11-24T01:15:00Z"
    }
  ]
}
```

---

### 2.6. Hủy đơn hàng & Tự động kích hoạt Hoàn tiền (`<<extend>>`)
* **Endpoint:** `POST /api/v1/orders/:order_id/cancel`
* **Quyền truy cập:** `CUSTOMER`, `STAFF`, `ADMIN`
* **Mô tả:**
  1. Kiểm tra đơn hàng đang ở trạng thái `PENDING` hoặc `CONFIRMED`.
  2. Chuyển trạng thái đơn sang `CANCELLED` và ghi `order_status_history`.
  3. Giải phóng số lượng tồn kho giữ chỗ (`reserved_quantity`) và ghi `inventory_transactions` (`RELEASE`).
  4. Nếu đơn đã thanh toán (`payment_status == 'PAID'`), tự động sinh bản ghi hoàn tiền trong bảng `refunds`.

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Hủy đơn hàng thành công",
  "data": {
    "order_id": 501,
    "status_code": "CANCELLED",
    "stock_released": true,
    "refund": {
      "refund_id": 10,
      "payment_id": 301,
      "refund_amount": 450000.00,
      "refund_status": "PENDING",
      "created_at": "2026-11-24T01:20:00Z"
    }
  }
}
```

---

### 2.7. Xác nhận Thanh toán & Xử lý Hoàn tiền
* **`POST /api/v1/orders/:order_id/payment/confirm`** (`STAFF`, `ADMIN`, hoặc Payment Webhook):
  - Request Body: `{ "transaction_code": "VNPAY-99887766" }`
  - Cập nhật `payments.payment_status = 'PAID'`, `paid_at = NOW()`.
* **`PATCH /api/v1/refunds/:refund_id/status`** (`STAFF`, `ADMIN`):
  - Request Body: `{ "refund_status": "COMPLETED" }`
  - Cập nhật trạng thái hoàn tiền trong bảng `refunds` và đổi `payments.payment_status = 'REFUNDED'`.

---

### 2.8. Tạo Vận đơn & Xuất Kho Giao hàng (`shipments`)
* **Endpoint:** `POST /api/v1/shipments`
* **Quyền truy cập:** `STAFF` (được phân công tại `order.warehouse_id`), `ADMIN`
* **Mô tả:** Quy tắc **1 Đơn hàng = 1 Vận đơn trọn gói**. Hệ thống tự động lấy `order.warehouse_id` và toàn bộ `order_items` của đơn hàng (đang ở trạng thái `CONFIRMED` hoặc `PROCESSING`) để đóng gói sang `shipment_items`, trừ tồn kho thực tế (`quantity -= qty`, `reserved_quantity -= qty`), ghi `inventory_transactions` (`EXPORT`), chuyển đơn hàng sang `SHIPPING` và ghi sự kiện đầu tiên vào `shipment_tracking_events`.

#### Request Body:
```json
{
  "order_id": 501,
  "shipper_id": 45
}
```
*(Hệ thống tự tính `cod_amount = order.total_amount` nếu `payment_method == 'COD'` và chưa thanh toán, ngược lại `cod_amount = 0`).*

#### Response `201 Created`:
```json
{
  "success": true,
  "message": "Tạo vận đơn và xuất kho thành công",
  "data": {
    "shipment_id": 701,
    "order_id": 501,
    "tracking_code": "TRK-20261124-0701",
    "shipper_id": 45,
    "status": {
      "status_id": 1,
      "status_code": "CREATED",
      "status_name": "Đã tạo vận đơn & Xuất kho"
    },
    "current_warehouse_id": 1,
    "cod_amount": 450000.00,
    "delivered_at": null
  }
}
```

---

### 2.9. Quét mã cập nhật hành trình Vận đơn & Xem Lịch sử Giao hàng
* **`POST /api/v1/shipments/:shipment_id/tracking-events`** (`STAFF`, `ADMIN`):
  - Ghi nhận kiện hàng di chuyển giữa các kho hoặc kết thúc giao hàng.
  - Chấp nhận `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED` và `RETURNED`. Vận đơn đã `CANCELLED` trả `422 ERR_INVALID_STATUS_TRANSITION`.
  - `warehouse_id` bắt buộc khi ghi nhận `RETURNED` và khi quét lần đầu cho kiện chưa có kho hiện tại. Với `CUSTOMER_PARCEL`, thao tác chỉ ghi nhận hành trình và trạng thái vận đơn. Nhân viên `STAFF` phải được phân công tại kho nhận lần quét.
  - **Đồng bộ tự động cho vận đơn `ORDER`:**
    - Nếu `status_code == "DELIVERED"`: cập nhật `shipments.delivered_at = NOW()`, tự động chuyển `orders.status = DELIVERED` (ghi `order_status_history`), và nếu đơn `COD` thì cập nhật `payments.payment_status = 'PAID'`, `paid_at = NOW()`.
    - Nếu `status_code == "RETURNED"`: tự động chuyển `orders.status = RETURNED` (ghi `order_status_history`), cộng hoàn tồn kho tại `warehouse_id` (`quantity += qty`) và ghi `inventory_transactions` (`RETURN`, gắn `shipment_id`).
    - `DELIVERY_FAILED` ghi nhận thất bại giao hàng. Hoàn tồn kho được xử lý khi ghi nhận `RETURNED`.
  - Request Body:
    ```json
    {
      "status_code": "IN_TRANSIT",
      "from_warehouse_id": 1,
      "warehouse_id": 2
    }
    ```
* **`GET /api/v1/shipments/tracking/:tracking_code`** (`CUSTOMER`, `STAFF`, `ADMIN`):
  - Khách hàng **Xem lịch sử giao hàng** chi tiết theo dòng thời gian (`shipment_tracking_events`).
  - Response `200 OK`:
    ```json
    {
      "success": true,
      "data": {
        "shipment_id": 701,
        "tracking_code": "TRK-20261124-0701",
        "order_id": 501,
        "current_status": "IN_TRANSIT",
        "current_warehouse": { "warehouse_id": 2, "warehouse_name": "Kho Trung Chuyển Đà Nẵng" },
        "delivered_at": null,
        "events": [
          {
            "event_id": 1002,
            "status_code": "IN_TRANSIT",
            "status_name": "Đang luân chuyển",
            "from_warehouse_id": 1,
            "warehouse_id": 2,
            "scanned_by": 30,
            "scanned_at": "2026-11-24T05:30:00Z"
          },
          {
            "event_id": 1001,
            "status_code": "CREATED",
            "status_name": "Đã xuất kho gốc",
            "from_warehouse_id": null,
            "warehouse_id": 1,
            "scanned_by": 22,
            "scanned_at": "2026-11-24T01:30:00Z"
          }
        ]
      }
    }
    ```

---

## 3. Đặc Tả Chi Tiết API: UC02 - Quản Lý Kho (Warehouses, Products, Inventory, Transactions)

### 3.1. Nhóm API Quản lý Sản phẩm (`products`)
| Method | Endpoint | Role | Request Body / Params | Mô tả |
| :---: | :--- | :---: | :--- | :--- |
| `POST` | `/api/v1/products` | `STAFF`, `ADMIN` | `{ "product_code": "PRD-01", "product_name": "...", "unit_price": 150000 }` | Tạo sản phẩm mới |
| `GET` | `/api/v1/products` | Tất cả | `?search=&page=1&limit=20` | Danh sách sản phẩm |
| `GET` | `/api/v1/products/:id` | Tất cả | Path `:id` | Chi tiết 1 sản phẩm |
| `PUT` | `/api/v1/products/:id` | `STAFF`, `ADMIN` | `{ "product_name": "...", "unit_price": 160000 }` | Cập nhật sản phẩm |

---

### 3.2. Nhóm API Quản lý Kho & Nhân viên Kho (`warehouses`, `warehouse_staff`)
| Method | Endpoint | Role | Request Body / Params | Mô tả |
| :---: | :--- | :---: | :--- | :--- |
| `POST` | `/api/v1/warehouses` | `ADMIN` | `{ "warehouse_name": "Kho Bưu Cục Quận 1", "address": "123 Lê Lợi..." }` | Tạo kho / bưu cục mới |
| `GET` | `/api/v1/warehouses` | `STAFF`, `ADMIN` | `?page=1&limit=20` | Danh sách tất cả kho |
| `PUT` | `/api/v1/warehouses/:id` | `ADMIN` | `{ "warehouse_name": "...", "address": "..." }` | Cập nhật thông tin kho |
| `POST` | `/api/v1/warehouses/:id/staff` | `ADMIN` | `{ "user_id": 22 }` | Phân công nhân viên vào kho (`warehouse_staff`) |
| `DELETE`| `/api/v1/warehouses/:id/staff/:user_id` | `ADMIN` | Path `:id`, `:user_id` | Gỡ nhân viên khỏi kho |

---

### 3.3. Xem danh sách Hàng Tồn Kho (`UC02.2 - Quản lý hàng tồn kho`)
* **Endpoint:** `GET /api/v1/warehouses/:warehouse_id/inventory`
* **Quyền truy cập:** `STAFF`, `ADMIN`
* **Query Parameters:** `search` (lọc theo mã/tên sản phẩm), `low_stock=true` (lọc hàng sắp hết), `page`, `limit`
* **Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "inventory_id": 1,
      "warehouse_id": 1,
      "warehouse_name": "Kho Bưu Cục Trung Tâm Hà Nội",
      "product": {
        "product_id": 12,
        "product_code": "PRD-001",
        "product_name": "Thùng carton tiêu chuẩn loại A",
        "unit_price": 150000.00
      },
      "quantity": 500,
      "reserved_quantity": 25,
      "available_quantity": 475
    }
  ]
}
```

---

### 3.4. Nhập hàng vào Kho (`IMPORT`)
* **Endpoint:** `POST /api/v1/inventory/import`
* **Quyền truy cập:** `STAFF`, `ADMIN`
* **Mô tả:** Tăng `inventory.quantity` tại kho chỉ định và ghi nhận lịch sử vào `inventory_transactions` (`transaction_type = 'IMPORT'`, `performed_by = user_id`).

#### Request Body:
```json
{
  "warehouse_id": 1,
  "items": [
    {
      "product_id": 12,
      "quantity": 100
    },
    {
      "product_id": 15,
      "quantity": 50
    }
  ]
}
```

#### Response `200 OK`:
```json
{
  "success": true,
  "message": "Nhập kho thành công",
  "data": {
    "warehouse_id": 1,
    "performed_by": 22,
    "transactions": [
      {
        "transaction_id": 5001,
        "product_id": 12,
        "transaction_type": "IMPORT",
        "quantity": 100,
        "new_stock_quantity": 600,
        "created_at": "2026-11-24T02:00:00Z"
      },
      {
        "transaction_id": 5002,
        "product_id": 15,
        "transaction_type": "IMPORT",
        "quantity": 50,
        "new_stock_quantity": 150,
        "created_at": "2026-11-24T02:00:00Z"
      }
    ]
  }
}
```

---

### 3.5. Xuất hàng khỏi Kho thủ công (`EXPORT`) & Kiểm kê Kho (`ADJUST`)
* **`POST /api/v1/inventory/export`** (`STAFF` thuộc kho, `ADMIN`):
  - **Chỉ dùng cho xuất kho nội bộ / xuất hủy hàng hỏng** (`shipment_id` luôn lưu `NULL`, tránh trừ trùng kho với `POST /api/v1/shipments`).
  - Kiểm tra `quantity - reserved_quantity >= export_qty` trước khi giảm `quantity` và ghi `inventory_transactions` (`EXPORT`).
  - Request Body:
    ```json
    {
      "warehouse_id": 1,
      "items": [
        { "product_id": 12, "quantity": 10 }
      ]
    }
    ```
* **`POST /api/v1/inventory/adjust`** (`STAFF` thuộc kho, `ADMIN`):
  - Điều chỉnh số lượng tồn kho thực tế khi kiểm kê định kỳ.
  - Nếu `actual_quantity < reserved_quantity`, hệ thống từ chối và trả về `422 ERR_BELOW_RESERVED_STOCK`.
  - Request Body:
    ```json
    {
      "warehouse_id": 1,
      "product_id": 12,
      "actual_quantity": 588
    }
    ```

---

### 3.6. Xem Lịch sử Hàng hóa Ra/Vào Kho (`UC02.3 - inventory_transactions`)
* **Endpoint:** `GET /api/v1/inventory/transactions`
* **Quyền truy cập:** `STAFF`, `ADMIN`
* **Query Parameters:**
  - `warehouse_id` (int, optional): Lọc theo kho
  - `product_id` (int, optional): Lọc theo sản phẩm
  - `shipment_id` (int, optional): Lọc theo vận đơn
  - `transaction_type` (string, optional): `IMPORT`, `EXPORT`, `RESERVE`, `RELEASE`, `RETURN`, `ADJUST`
  - `performed_by` (int, optional): Lọc theo nhân viên thực hiện
  - `from_date`, `to_date` (YYYY-MM-DD, optional)
  - `page` (default `1`), `limit` (default `20`)

#### Response `200 OK`:
```json
{
  "success": true,
  "data": [
    {
      "transaction_id": 5005,
      "warehouse": {
        "warehouse_id": 1,
        "warehouse_name": "Kho Bưu Cục Trung Tâm Hà Nội"
      },
      "product": {
        "product_id": 12,
        "product_code": "PRD-001",
        "product_name": "Thùng carton tiêu chuẩn loại A"
      },
      "shipment_id": 701,
      "performed_by": 22,
      "transaction_type": "EXPORT",
      "quantity": -2,
      "created_at": "2026-11-24T01:30:00Z"
    },
    {
      "transaction_id": 5001,
      "warehouse": {
        "warehouse_id": 1,
        "warehouse_name": "Kho Bưu Cục Trung Tâm Hà Nội"
      },
      "product": {
        "product_id": 12,
        "product_code": "PRD-001",
        "product_name": "Thùng carton tiêu chuẩn loại A"
      },
      "shipment_id": null,
      "performed_by": 22,
      "transaction_type": "IMPORT",
      "quantity": 100,
      "created_at": "2026-11-24T01:00:00Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total_items": 2,
    "total_pages": 1
  }
}
```

---

## 4. Bảng Mã Lỗi Hệ Thống Chuẩn (Standard Error Codes)

| HTTP Status | Mã lỗi (`error.code`) | Ý nghĩa & Nguyên nhân |
| :---: | :--- | :--- |
| `400` | `ERR_INVALID_REQUEST` | Dữ liệu đầu vào thiếu trường bắt buộc hoặc sai định dạng JSON. |
| `400` | `ERR_INSUFFICIENT_STOCK` | Số lượng tồn kho khả dụng (`quantity - reserved_quantity`) không đủ để tạo đơn hoặc xuất kho. |
| `401` | `ERR_UNAUTHORIZED` | Thiếu JWT Token hoặc Token đã hết hạn. |
| `403` | `ERR_FORBIDDEN` | Người dùng không có quyền thực hiện thao tác (VD: `CUSTOMER` gọi API nhập kho). |
| `403` | `ERR_WAREHOUSE_ACCESS_DENIED` | Nhân viên `STAFF` thao tác trên `warehouse_id` không nằm trong danh sách phân công `warehouse_staff`. |
| `404` | `ERR_RESOURCE_NOT_FOUND` | Không tìm thấy `order_id`, `warehouse_id`, `product_id`, hoặc `tracking_code`. |
| `409` | `ERR_DUPLICATE_CODE` | Trùng mã `product_code`, `order_code`, hoặc `tracking_code`. |
| `422` | `ERR_INVALID_STATUS_TRANSITION` | Chuyển trạng thái đơn hàng hoặc hủy đơn hàng trái với quy tắc State Machine. |
| `422` | `ERR_BELOW_RESERVED_STOCK` | Số lượng kiểm kê thực tế (`actual_quantity`) nhỏ hơn số lượng đang giữ chỗ (`reserved_quantity`). |
| `500` | `ERR_INTERNAL_SERVER` | Lỗi hệ thống hoặc lỗi kết nối PostgreSQL. |

---

## 5. API tích hợp Customer-service

Các endpoint dưới đây dùng cấu trúc `success`, `message` và `data` theo mục 1. Mã vận đơn được truyền qua `tracking_code`.

### 5.1. API công khai

| Phương thức và endpoint | Dữ liệu trong `data` khi thành công |
| --- | --- |
| `GET /api/v1/public/warehouses/drop-off` | Danh sách kho có `is_drop_off = true`. Mỗi phần tử gồm `warehouse_id`, `warehouse_name` và `address`. |
| `GET /api/v1/public/shipments/tracking/:tracking_code` | `tracking_code`, `current_status`, `current_status_name`, `updated_at`, `delivered_at`, `current_warehouse` và `events`. |

Cả hai endpoint trả `200 OK` và truy cập trực tiếp. API tracking trả `404 ERR_RESOURCE_NOT_FOUND` nếu mã vận đơn không tồn tại. `current_warehouse` chứa `warehouse_name` và `address` hoặc có giá trị `null`. Mỗi sự kiện có `status_code`, `status_name`, `area` và `occurred_at`, theo thứ tự mới nhất trước.

### 5.2. API nội bộ

Customer-service gửi `X-API-Key` khớp với `INTERNAL_API_KEY` của API Go. Nếu thiếu khóa, khóa sai hoặc dịch vụ chưa được cấu hình khóa, API trả `401 ERR_UNAUTHORIZED`. Hai endpoint `POST` cần `Idempotency-Key` có tối đa 128 ký tự. Mã vận đơn và khóa phải dùng được trong một đoạn đường dẫn URL. Dữ liệu không hợp lệ trả `400 ERR_INVALID_REQUEST`.

| Phương thức và endpoint | Kết quả |
| --- | --- |
| `POST /api/v1/internal/shipments/submissions` | `200 OK`, `data.status = CONFIRMED` khi đã tiếp nhận kiện. Gửi lại cùng khóa với cùng nội dung nhận lại kết quả đã lưu. Đổi nội dung với cùng khóa hoặc dùng khóa khác với mã vận đơn đã tồn tại trả `409 ERR_DUPLICATE_CODE`. |
| `GET /api/v1/internal/shipments/submissions/:tracking_code` | `200 OK`, `data.status = FOUND` hoặc `NOT_FOUND`. Kết quả `FOUND` có thêm `shipment_id`, `current_status` và `updated_at`. |
| `POST /api/v1/internal/shipments/submissions/:tracking_code/cancel` | `200 OK`, `data.status = CONFIRMED` nếu kiện chuyển từ `CREATED` sang `CANCELLED`. Kiện không tồn tại hoặc đã rời `CREATED` trả `REJECTED`. Cùng mã vận đơn và khóa hủy cho cùng nội dung trả lại kết quả đã lưu. Đổi nội dung cho cùng mã vận đơn và khóa hủy trả `409 ERR_DUPLICATE_CODE`. |
| `GET /api/v1/internal/shipments/submissions/:tracking_code/cancellations/:request_key` | `200 OK`, `data.status = CONFIRMED`, `REJECTED` hoặc `NOT_FOUND`. `request_key` là giá trị `Idempotency-Key` đã gửi khi yêu cầu hủy. |
| `GET /api/v1/internal/shipments/tracking/:tracking_code` | Private tracking: existing public fields plus `source_type`, nullable `external_customer_id` (int64), nullable `shipper_user_id` (positive int32). Owner and shipper IDs are present only for `CUSTOMER_PARCEL`. `Cache-Control: no-store`; never expose through the public route. |
| `PUT /api/v1/internal/shipments/submissions/:tracking_code/shipper` | Trusted Admin assignment bridge, existing `X-API-Key` authentication. Required JSON `{ "shipper_user_id": 7 }`; positive int32 Admin **user ID**, validated active by Admin before this write. Returns private tracking above. Missing/invalid ID: 400; missing tracking code: 404; `ORDER`, `DELIVERED`, `RETURNED`, `CANCELLED`: 409. Assignment locks the existing shipment, supports safe same-ID replay and reassignment, changes no status/events/inventory, creates no tables. `ORDER` retains local-user namespace/validation. |
| `GET /api/v1/internal/customers/:customer_id/shipments/summary?from=...&before=...` | `200 OK`, thống kê theo khách hàng và khoảng thời gian tạo vận đơn. |

Ví dụ JSON gửi kiện `CUSTOMER_PARCEL`

```json
{
  "tracking_code": "CP-42",
  "external_customer_id": 123,
  "creation_channel": "ONLINE",
  "pickup_method": "DROP_OFF",
  "drop_off_warehouse_id": 3,
  "sender_name": "Nguyễn Văn A",
  "sender_phone": "0900000001",
  "sender_address": "12 Nguyễn Huệ",
  "recipient_name": "Trần Thị B",
  "recipient_phone": "0900000002",
  "recipient_address": "34 Lê Lợi",
  "weight_kg": 1.25,
  "length_cm": 30,
  "width_cm": 20,
  "height_cm": 10,
  "note": "Hàng dễ vỡ",
  "items": [{"name": "Ly", "quantity": 2}]
}
```

`creation_channel` accepts `ONLINE` or `COUNTER`; omission defaults to `ONLINE`. `external_customer_id` must be a positive 64-bit integer for `ONLINE`. For `COUNTER`, an absent/null/zero customer ID is stored as SQL NULL; a negative ID or invalid channel is rejected. No customer identity is invented for anonymous counter parcels. These submissions require the existing internal API key; an authenticated Customer cannot own or read an anonymous parcel through Customer routes. Default/explicit `ONLINE` use the same idempotency hash as legacy submissions; changing to `COUNTER` with the same key conflicts. `DROP_OFF` requires an eligible `drop_off_warehouse_id`; `HOME_PICKUP` omits it or sends null. Weight, dimensions, note, and the JSON object array `items` remain optional.

Yêu cầu hủy có thể bỏ trống body hoặc gửi JSON như `{"reason":"Khách yêu cầu hủy"}`. Khi gửi hoặc hủy kiện, `data` có `status`, `tracking_code` và `request_key`. Với yêu cầu hủy bị từ chối, `reason` có giá trị `PARCEL_NOT_FOUND` hoặc `SHIPMENT_NOT_CREATED`.

### 5.3. Nhóm trạng thái thống kê

`customer_id` là số nguyên dương 64 bit. Hai tham số RFC3339 `from` và `before` đều tùy chọn. `from` bao gồm mốc bắt đầu, còn `before` loại trừ mốc kết thúc. Khi truyền cả hai, `from` phải nhỏ hơn `before`. Mã hóa dấu `+` trong độ lệch múi giờ thành `%2B` trong URL.

| Trường trong `data` | Trạng thái được đếm |
| --- | --- |
| `created` | `CREATED` |
| `in_transit` | `IN_TRANSIT`, `OUT_FOR_DELIVERY` |
| `delivered` | `DELIVERED` |
| `failed` | `DELIVERY_FAILED`, `RETURNED` |
| `cancelled` | `CANCELLED` |

Phản hồi còn có `customer_id`, `from`, `before`, `total` và `counts_by_status`. `from` và `before` có giá trị `null` khi bị bỏ qua. `total` là tổng số vận đơn trong khoảng lọc và `counts_by_status` đếm theo từng mã trạng thái có dữ liệu.
