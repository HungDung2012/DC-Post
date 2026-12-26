import test from "node:test";
import assert from "node:assert/strict";
import { gpsAvailability, gpsRefreshInterval, visibleGpsLocation } from "../../client/src/features/shipments/gps.ts";

const now = Date.parse("2026-12-06T10:00:00Z");
const detail = { shipment: { syncStatus: "SYNCED", cancellationStatus: "NONE" }, tracking: { sourceStatus: "IN_TRANSIT" } };
const location = { latitude: 0, longitude: 0, accuracyM: null, recordedAt: "2026-12-06T09:59:45Z", receivedAt: "2026-12-06T09:59:46Z" };
const gps = { availability: "AVAILABLE", sourceStatus: "IN_TRANSIT", location };

test("GPS polls active data every 15 seconds, unavailable/unsynced data every 30 seconds", () => {
  for (const availability of ["AVAILABLE", "STALE", "NO_LOCATION", "NOT_IN_TRANSIT"]) {
    assert.equal(gpsRefreshInterval(detail, { ...gps, availability }), 15000);
  }
  for (const availability of ["NOT_SYNCED", "NOT_ASSIGNED", "UNAVAILABLE"]) {
    assert.equal(gpsRefreshInterval(detail, { ...gps, availability, location: null }), 30000);
  }
  assert.equal(gpsRefreshInterval(detail, undefined, 503), 30000);
  assert.equal(gpsRefreshInterval(detail, gps, undefined, true), 30000);
  assert.equal(gpsRefreshInterval(detail, undefined), 30000);
});

test("GPS polling stops for permanent HTTP failures and confirmed terminal states", () => {
  for (const status of [400, 401, 403, 404, 429]) assert.equal(gpsRefreshInterval(detail, gps, status), false);
  for (const sourceStatus of ["DELIVERED", "RETURNED", "CANCELLED"]) {
    const terminal = { ...detail, tracking: { sourceStatus } };
    assert.equal(gpsRefreshInterval(terminal, gps), false);
    assert.equal(visibleGpsLocation(terminal, gps, false, now), null);
  }
  const cancelled = { ...detail, shipment: { ...detail.shipment, cancellationStatus: "CONFIRMED" } };
  assert.equal(gpsRefreshInterval(cancelled, gps), false);
  assert.equal(gpsRefreshInterval(detail, { ...gps, availability: "COMPLETED" }), false);
  assert.equal(gpsRefreshInterval(undefined, gps), false);
  for (const cancellationStatus of ["REQUESTED", "UNKNOWN"]) {
    assert.equal(gpsRefreshInterval({ ...detail, shipment: { ...detail.shipment, cancellationStatus } }, gps), 15000);
  }
});

test("GPS hides cached coordinates on errors, completion and non-location states", () => {
  assert.equal(visibleGpsLocation(detail, gps, true, now), null);
  for (const availability of ["COMPLETED", "NOT_IN_TRANSIT", "NOT_SYNCED", "NOT_ASSIGNED", "NO_LOCATION", "UNAVAILABLE"]) {
    assert.equal(visibleGpsLocation(detail, { ...gps, availability }, false, now), null);
  }
  assert.equal(visibleGpsLocation(undefined, gps, false, now), null);
  assert.equal(visibleGpsLocation(detail, { ...gps, sourceStatus: "DELIVERED" }, false, now), null);
});

test("GPS accepts actual zero coordinates, rejects invalid/future data, and marks old samples stale", () => {
  assert.deepEqual(visibleGpsLocation(detail, gps, false, now), location);
  assert.equal(gpsAvailability(detail, gps, false, now), "AVAILABLE");
  const old = { ...gps, location: { ...location, recordedAt: "2026-12-06T09:57:59Z" } };
  assert.equal(gpsAvailability(detail, old, false, now), "STALE");
  assert.deepEqual(visibleGpsLocation(detail, old, false, now), old.location);
  for (const invalid of [
    { latitude: 91 }, { longitude: -181 }, { latitude: NaN }, { longitude: Infinity },
    { recordedAt: "invalid" }, { receivedAt: "invalid" }, { recordedAt: "2026-12-06T10:02:00Z" },
  ]) {
    assert.equal(visibleGpsLocation(detail, { ...gps, location: { ...location, ...invalid } }, false, now), null);
    assert.equal(gpsAvailability(detail, { ...gps, location: { ...location, ...invalid } }, false, now), "UNAVAILABLE");
  }
});
