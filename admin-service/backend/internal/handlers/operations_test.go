package handlers

import "testing"

func TestShipperStatusTransitions(t *testing.T) {
	cases := []struct {
		from, to string
		want     bool
	}{
		{"PENDING_PICKUP", "PICKED_UP", true},
		{"PICKED_UP", "DELIVERING", true},
		{"WAITING_DELIVERY", "DELIVERING", false},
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
