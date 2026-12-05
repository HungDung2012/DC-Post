package handlers

import "testing"

func TestStatusTransitions(t *testing.T) {
	cases := []struct {
		from, to string
		want     bool
	}{
		{"PENDING_PICKUP", "CANCELLED", true},
		{"PENDING_PICKUP", "DELIVERED", false},
		{"PICKED_UP", "IN_WAREHOUSE", true},
		{"IN_WAREHOUSE", "OUT_WAREHOUSE", true},
		{"WAITING_DELIVERY", "DELIVERING", true},
		{"DELIVERING", "DELIVERED", true},
		{"DELIVERING", "FAILED", true},
		{"FAILED", "WAITING_DELIVERY", true},
		{"DELIVERED", "CANCELLED", false},
		{"CANCELLED", "PENDING_PICKUP", false},
	}
	for _, c := range cases {
		if got := hasRole(transitions[c.from], c.to); got != c.want {
			t.Errorf("%s -> %s: got %v want %v", c.from, c.to, got, c.want)
		}
	}
}

func TestShipperStatusTransitions(t *testing.T) {
	cases := []struct {
		from, to string
		want     bool
	}{
		{"PENDING_PICKUP", "PICKED_UP", true},
		{"PICKED_UP", "DELIVERING", true},
		{"WAITING_DELIVERY", "DELIVERING", true},
		{"DELIVERING", "DELIVERED", true},
		{"DELIVERING", "FAILED", true},
		{"PENDING_PICKUP", "DELIVERED", false},
		{"IN_WAREHOUSE", "OUT_WAREHOUSE", false},
		{"DELIVERED", "FAILED", false},
	}
	for _, test := range cases {
		if got := hasRole(shipperTransitions[test.from], test.to); got != test.want {
			t.Errorf("nhân viên vận chuyển: %s -> %s: got %v want %v", test.from, test.to, got, test.want)
		}
	}
}

func TestRandomCode(t *testing.T) {
	a, e := randomCode()
	if e != nil || len(a) != 16 {
		t.Fatal("invalid code", a, e)
	}
	b, e := randomCode()
	if e != nil || a == b {
		t.Fatal("unexpected duplicate code", e)
	}
}
