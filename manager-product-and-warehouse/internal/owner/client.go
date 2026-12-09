// Package owner performs bounded, authenticated reads without persistent replicas.
package owner

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

var ErrUnavailable = apperror.New(503, "ERR_OWNER_UNAVAILABLE", "Owner service unavailable", nil)

type Contact struct {
	Name    string `json:"name"`
	Phone   string `json:"phone"`
	Address string `json:"address"`
}
type Snapshot struct {
	TrackingCode       string    `json:"trackingCode"`
	Sender             Contact   `json:"sender"`
	Recipient          Contact   `json:"recipient"`
	PickupMethod       string    `json:"pickupMethod"`
	DropOffWarehouseID *int      `json:"dropOffWarehouseId"`
	CreatedAt          time.Time `json:"createdAt"`
}

// Parcel retains the exact canonical payload, including fields unknown to Warehouse.
type Parcel struct {
	CustomerID *int64          `json:"customerId"`
	Shipment   Snapshot        `json:"-"`
	Raw        json.RawMessage `json:"-"`
}

func (p *Parcel) UnmarshalJSON(b []byte) error {
	var v struct {
		CustomerID *int64   `json:"customerId"`
		Shipment   Snapshot `json:"shipment"`
	}
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	p.CustomerID = v.CustomerID
	p.Shipment = v.Shipment
	p.Raw = append(p.Raw[:0], b...)
	return nil
}
func (p Parcel) MarshalJSON() ([]byte, error) { return p.Raw, nil }

type Page struct {
	Items         []Parcel `json:"items"`
	TotalElements int      `json:"totalElements"`
	TotalPages    int      `json:"totalPages"`
	Page          int      `json:"page"`
	Size          int      `json:"size"`
}
type Staff struct {
	StaffID  int      `json:"user_id"`
	Active   bool     `json:"active"`
	Roles    []string `json:"roles"`
	FullName string   `json:"full_name"`
}
type Client struct {
	base, key string
	http      *http.Client
}
type Customer struct{ Client }
type StaffClient struct{ Client }

func newClient(base, key string, h *http.Client) Client {
	if h == nil {
		h = &http.Client{Timeout: 5 * time.Second}
	}
	cloned := *h
	cloned.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	h = &cloned
	return Client{strings.TrimRight(base, "/"), strings.TrimSpace(key), h}
}
func NewCustomer(base, key string, h *http.Client) *Customer {
	return &Customer{newClient(base, key, h)}
}
func NewStaff(base, key string, h *http.Client) *StaffClient {
	return &StaffClient{newClient(base, key, h)}
}
func (c Client) request(ctx context.Context, method, path string, body any, out any) error {
	if c.base == "" || c.key == "" {
		return ErrUnavailable
	}
	var b bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&b).Encode(body); err != nil {
			return ErrUnavailable
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, &b)
	if err != nil {
		return ErrUnavailable
	}
	req.Header.Set("X-API-Key", c.key)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return ErrUnavailable
	}
	defer res.Body.Close()
	if res.StatusCode == 404 {
		return apperror.ErrResourceNotFound
	}
	if res.StatusCode != 200 {
		return ErrUnavailable
	}
	if err = json.NewDecoder(io.LimitReader(res.Body, 8<<20)).Decode(out); err != nil {
		return ErrUnavailable
	}
	return nil
}
func (c *Customer) Get(ctx context.Context, code string) (Parcel, error) {
	var p Parcel
	err := c.request(ctx, "GET", "/api/v1/internal/shipments/by-tracking/"+url.PathEscape(code), nil, &p)
	if err == nil && (p.Shipment.TrackingCode != code || len(p.Raw) == 0) {
		err = ErrUnavailable
	}
	return p, err
}
func (c *Customer) List(ctx context.Context, page, size int, q string, customerID *int64) (Page, error) {
	v := url.Values{"page": {strconv.Itoa(page)}, "size": {strconv.Itoa(size)}}
	if q != "" {
		v.Set("q", q)
	}
	if customerID != nil {
		v.Set("customerId", strconv.FormatInt(*customerID, 10))
	}
	var p Page
	err := c.request(ctx, "GET", "/api/v1/internal/shipments?"+v.Encode(), nil, &p)
	if err == nil && (p.Items == nil || p.Page != page || p.Size != size || p.TotalElements < 0 || p.TotalPages < 0 || p.TotalElements < len(p.Items)) {
		return Page{}, ErrUnavailable
	}
	if err == nil {
		for _, item := range p.Items {
			if item.Shipment.TrackingCode == "" {
				return Page{}, ErrUnavailable
			}
		}
	}
	return p, err
}
func (c *Customer) Batch(ctx context.Context, codes []string) ([]Parcel, error) {
	if len(codes) == 0 {
		return []Parcel{}, nil
	}
	if len(codes) > 100 {
		return nil, fmt.Errorf("batch exceeds 100")
	}
	var p struct {
		Items []Parcel `json:"items"`
	}
	err := c.request(ctx, "POST", "/api/v1/internal/shipments/batch", map[string]any{"trackingCodes": codes}, &p)
	return p.Items, err
}
func (c *StaffClient) Get(ctx context.Context, id int) (Staff, error) {
	var s Staff
	err := c.request(ctx, "GET", "/internal/staff/"+strconv.Itoa(id), nil, &s)
	if err == nil && s.StaffID != id {
		return Staff{}, ErrUnavailable
	}
	return s, err
}
