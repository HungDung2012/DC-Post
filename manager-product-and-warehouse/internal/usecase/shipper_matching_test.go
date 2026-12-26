package usecase

import (
	"math"
	"testing"
)

func TestRankShipperCandidatesUsesDistanceLoadAndReadiness(t *testing.T) {
	lat, lng, far := 21.0, 105.8, 106.0
	candidates := []ShipperCandidate{
		{UserID: 9, Lat: &lat, Lng: &lng, GPSActive: true},
		{UserID: 2, Area: "Quận Đống Đa"},
		{UserID: 3, Area: "Thành phố Hà Nội"},
		{UserID: 4, Lat: &lat, Lng: &far, GPSActive: true, Area: "Quận Đống Đa"},
		{UserID: 1, Lat: &lat, Lng: &lng, GPSActive: true},
	}
	got := RankShipperCandidates(MatchTarget{Lat: &lat, Lng: &lng, Address: "12 Thái Hà, Đống Đa, Hà Nội"}, candidates, map[int]int{9: 1, 3: 1, 4: 6}, map[int]bool{1: true})
	want := []struct {
		id    int
		score float64
	}{{9, 93}, {2, 75}, {3, 53}, {4, 15}}
	if len(got) != len(want) {
		t.Fatalf("ranked candidates = %+v", got)
	}
	for i, rank := range got {
		if rank.UserID != want[i].id || math.Abs(rank.Score-want[i].score) > 1e-9 {
			t.Fatalf("rank %d = %+v, want %+v", i, rank, want[i])
		}
	}
}

func TestRankShipperCandidatesBreaksTiesByLoadThenID(t *testing.T) {
	got := RankShipperCandidates(MatchTarget{Address: "Bình Thạnh, TP Hồ Chí Minh"}, []ShipperCandidate{
		{UserID: 1}, {UserID: 4}, {UserID: 2},
	}, map[int]int{1: 7, 4: 5, 2: 5}, nil)
	if len(got) != 3 || got[0].UserID != 2 || got[1].UserID != 4 || got[2].UserID != 1 {
		t.Fatalf("ranked candidates = %+v", got)
	}
}

func TestRankShipperCandidatesRecognizesDistrictBeforeProvince(t *testing.T) {
	got := RankShipperCandidates(MatchTarget{Address: "12 Thái Hà, Đống Đa, Hà Nội, Việt Nam"}, []ShipperCandidate{
		{UserID: 1, Area: "Hà Nội"}, {UserID: 2, Area: "Đống Đa"}, {UserID: 3, Area: "Thái Hà"},
	}, nil, nil)
	if len(got) != 3 || got[0].UserID != 2 || got[0].Score != 75 || got[1].Score != 60 || got[2].Score != 60 {
		t.Fatalf("district, city and street scores: %+v", got)
	}
}

func TestRankShipperCandidatesDistinguishesStreetNumberFromDistrict(t *testing.T) {
	got := RankShipperCandidates(MatchTarget{Address: "1 Lê Lợi, Quận 3, TP Hồ Chí Minh"}, []ShipperCandidate{
		{UserID: 1, Area: "Quận 1"}, {UserID: 2, Area: "Quận 3"},
	}, nil, nil)
	if len(got) != 2 || got[0].UserID != 2 || got[0].Score != 75 || got[1].Score != 35 {
		t.Fatalf("district scores: %+v", got)
	}
}
