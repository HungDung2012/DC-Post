package handlers

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

// This bridge reads only Admin's canonical latest GPS and resolves ownership from
// Warehouse on every request. It does not create an Admin shipment or touch Kafka.
type gpsBridge struct {
	base, warehouseKey, customerKey string
	client                          *http.Client
	active                          func(context.Context, int32) (bool, error)
	location                        func(context.Context, int32) (*models.ShipperLocation, error)
}
type privateParcel struct {
	TrackingCode string `json:"tracking_code"`
	Source       string `json:"source_type"`
	Status       string `json:"current_status"`
	Owner        *int64 `json:"external_customer_id"`
	Shipper      *int32 `json:"shipper_user_id"`
}
type customerPoint struct {
	Latitude  float64   `json:"latitude"`
	Longitude float64   `json:"longitude"`
	Accuracy  *float64  `json:"accuracy_m"`
	Recorded  time.Time `json:"recorded_at"`
	Received  time.Time `json:"received_at"`
}
type customerGPS struct {
	Code         string         `json:"tracking_code"`
	Owner        int64          `json:"external_customer_id"`
	Status       string         `json:"current_status"`
	Availability string         `json:"availability"`
	Location     *customerPoint `json:"location"`
}

func newGPSBridge(base, warehouseKey, customerKey string) *gpsBridge {
	if strings.TrimSpace(base) == "" {
		base = "http://localhost:8082"
	}
	return &gpsBridge{base: strings.TrimRight(base, "/"), warehouseKey: warehouseKey, customerKey: customerKey,
		client: &http.Client{Timeout: 4 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, active: activeGPSShipper, location: latestCustomerLocation}
}
func configuredGPSBridge() *gpsBridge {
	return newGPSBridge(os.Getenv("WAREHOUSE_BASE_URL"), os.Getenv("WAREHOUSE_API_KEY"), os.Getenv("CUSTOMER_GPS_API_KEY"))
}
func CustomerShipmentLocation(c *gin.Context)      { configuredGPSBridge().customerLocation(c) }
func AssignCustomerShipmentShipper(c *gin.Context) { configuredGPSBridge().assign(c) }
func (b *gpsBridge) configured() bool {
	u, err := url.Parse(b.base)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" && u.User == nil && u.RawQuery == "" && u.Fragment == "" && strings.TrimSpace(b.warehouseKey) != "" && strings.TrimSpace(b.customerKey) != "" && b.customerKey != b.warehouseKey
}
func gpsError(c *gin.Context, status int) { c.JSON(status, gin.H{"error": http.StatusText(status)}) }
func validParcel(p privateParcel, code string) bool {
	if !validAssignmentParcel(p, code) || p.Owner == nil || *p.Owner <= 0 {
		return false
	}
	return true
}
func validAssignmentParcel(p privateParcel, code string) bool {
	if p.TrackingCode != code || p.Source != "CUSTOMER_PARCEL" || p.Owner != nil && *p.Owner <= 0 || p.Shipper != nil && *p.Shipper <= 0 {
		return false
	}
	switch p.Status {
	case "CREATED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "DELIVERY_FAILED", "CANCELLED":
		return true
	}
	return false
}
func (b *gpsBridge) warehouse(ctx context.Context, method, path string, body []byte) (privateParcel, int) {
	var p privateParcel
	req, err := http.NewRequestWithContext(ctx, method, b.base+path, bytes.NewReader(body))
	if err != nil {
		return p, 502
	}
	req.Header.Set("X-API-Key", b.warehouseKey)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := b.client.Do(req)
	if err != nil {
		return p, 503
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		switch resp.StatusCode {
		case 400, 404, 409:
			return p, resp.StatusCode
		default:
			return p, 502
		}
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 64*1024+1))
	if err != nil || len(raw) > 64*1024 {
		return p, 502
	}
	var envelope struct {
		Success bool           `json:"success"`
		Data    *privateParcel `json:"data"`
	}
	if err = json.Unmarshal(raw, &envelope); err != nil || !envelope.Success || envelope.Data == nil {
		return p, 502
	}
	return *envelope.Data, 200
}
func (b *gpsBridge) customerLocation(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	if !b.configured() {
		gpsError(c, 503)
		return
	}
	key := c.GetHeader("X-API-Key")
	if subtle.ConstantTimeCompare([]byte(key), []byte(b.customerKey)) != 1 {
		gpsError(c, 401)
		return
	}
	owner, err := strconv.ParseInt(c.Query("customer_id"), 10, 64)
	if err != nil || owner <= 0 {
		gpsError(c, 400)
		return
	}
	code := c.Param("code")
	if code == "" || len(code) > 100 {
		gpsError(c, 400)
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	p, status := b.warehouse(ctx, "GET", "/api/v1/internal/shipments/tracking/"+url.PathEscape(code), nil)
	if status != 200 {
		gpsError(c, status)
		return
	}
	if !validParcel(p, code) {
		gpsError(c, 502)
		return
	}
	if *p.Owner != owner {
		gpsError(c, 404)
		return
	}
	out := customerGPS{Code: code, Owner: owner, Status: p.Status, Availability: "NOT_IN_TRANSIT"}
	switch p.Status {
	case "DELIVERED", "RETURNED", "CANCELLED":
		out.Availability = "COMPLETED"
	case "IN_TRANSIT", "OUT_FOR_DELIVERY":
		out.Availability = "NOT_ASSIGNED"
		if p.Shipper != nil {
			out.Availability = "NO_LOCATION"
			active, err := b.active(ctx, *p.Shipper)
			if err != nil {
				gpsError(c, 503)
				return
			}
			if active {
				point, err := b.location(ctx, *p.Shipper)
				if err != nil {
					gpsError(c, 503)
					return
				}
				if validCustomerPoint(point) {
					out.Availability = "AVAILABLE"
					out.Location = &customerPoint{point.Latitude, point.Longitude, point.AccuracyM, point.RecordedAt, point.ReceivedAt}
				}
			}
		}
	}
	c.JSON(200, out)
}
func validCustomerPoint(p *models.ShipperLocation) bool {
	if p == nil || !p.IsSharing {
		return false
	}
	finite := func(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }
	return finite(p.Latitude) && finite(p.Longitude) && p.Latitude >= -90 && p.Latitude <= 90 && p.Longitude >= -180 && p.Longitude <= 180 &&
		(p.AccuracyM == nil || finite(*p.AccuracyM) && *p.AccuracyM >= 0) && !p.RecordedAt.IsZero() && !p.ReceivedAt.IsZero() && !p.RecordedAt.After(p.ReceivedAt) && p.RecordedAt.Before(time.Now().Add(30*time.Second)) && p.ReceivedAt.Before(time.Now().Add(30*time.Second))
}
func (b *gpsBridge) assign(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	var input struct {
		Shipper int32 `json:"shipper_user_id"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1024)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	if decoder.Decode(&input) != nil || input.Shipper <= 0 || decoder.Decode(&struct{}{}) != io.EOF {
		gpsError(c, 400)
		return
	}
	if !b.configured() {
		gpsError(c, 503)
		return
	}
	code := c.Param("code")
	if code == "" || len(code) > 100 {
		gpsError(c, 400)
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	active, err := b.active(ctx, input.Shipper)
	if err != nil {
		gpsError(c, 503)
		return
	}
	if !active {
		gpsError(c, 400)
		return
	}
	body, _ := json.Marshal(gin.H{"shipper_user_id": input.Shipper})
	p, status := b.warehouse(ctx, "PUT", "/api/v1/internal/shipments/submissions/"+url.PathEscape(code)+"/shipper", body)
	if status != 200 {
		gpsError(c, status)
		return
	}
	if !validAssignmentParcel(p, code) || p.Shipper == nil || *p.Shipper != input.Shipper {
		gpsError(c, 502)
		return
	}
	c.JSON(200, gin.H{"tracking_code": p.TrackingCode, "shipper_user_id": *p.Shipper})
}
func activeGPSShipper(ctx context.Context, id int32) (bool, error) {
	var count int64
	err := db().WithContext(ctx).Model(&models.Shipper{}).
		Joins("JOIN staff_accounts ON staff_accounts.user_id = shippers.user_id").
		Where("shippers.user_id = ? AND staff_accounts.status = ?", id, "active").
		Where("EXISTS (SELECT 1 FROM staff_account_roles ur JOIN staff_roles r ON r.role_id = ur.role_id WHERE ur.user_id = staff_accounts.user_id AND r.role_name = ?)", "Shipper").Count(&count).Error
	return count > 0, err
}
func latestCustomerLocation(ctx context.Context, id int32) (*models.ShipperLocation, error) {
	var point models.ShipperLocation
	err := db().WithContext(ctx).Where("user_id = ?", id).First(&point).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &point, err
}
