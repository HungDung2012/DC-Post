package usecase

import (
	"math"
	"sort"
	"strings"
	"unicode"

	"dc-post/manager-product-and-warehouse/internal/owner"
	"golang.org/x/text/unicode/norm"
)

type ShipperCandidate = owner.ShipperCandidate

type MatchTarget struct {
	Lat     *float64
	Lng     *float64
	Address string
}

type ScoredCandidate struct {
	ShipperCandidate
	Score      float64
	ActiveLoad int
}

func RankShipperCandidates(target MatchTarget, candidates []ShipperCandidate, activeLoads map[int]int, declined map[int]bool) []ScoredCandidate {
	ranked := make([]ScoredCandidate, 0, len(candidates))
	for _, candidate := range candidates {
		if declined[candidate.UserID] {
			continue
		}
		load := activeLoads[candidate.UserID]
		score := math.Max(0, 35-float64(load)*7)
		if candidate.GPSActive {
			score += 15
		}
		if target.Lat != nil && target.Lng != nil && candidate.GPSActive && candidate.Lat != nil && candidate.Lng != nil {
			score += 50 * math.Max(0, 1-haversineKM(*target.Lat, *target.Lng, *candidate.Lat, *candidate.Lng)/20)
		} else {
			score += areaMatchScore(candidate.Area, target.Address)
		}
		ranked = append(ranked, ScoredCandidate{ShipperCandidate: candidate, Score: score, ActiveLoad: load})
	}
	sort.SliceStable(ranked, func(i, j int) bool {
		a, b := ranked[i], ranked[j]
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		if a.ActiveLoad != b.ActiveLoad {
			return a.ActiveLoad < b.ActiveLoad
		}
		return a.UserID < b.UserID
	})
	return ranked
}

func haversineKM(lat1, lng1, lat2, lng2 float64) float64 {
	const radians = math.Pi / 180
	dLat, dLng := (lat2-lat1)*radians, (lng2-lng1)*radians
	a := math.Pow(math.Sin(dLat/2), 2) + math.Cos(lat1*radians)*math.Cos(lat2*radians)*math.Pow(math.Sin(dLng/2), 2)
	return 2 * 6371 * math.Asin(math.Sqrt(math.Min(1, math.Max(0, a))))
}

func areaMatchScore(area, address string) float64 {
	parts := strings.FieldsFunc(address, areaSeparator)
	if len(parts) > 0 && normalizeArea(parts[len(parts)-1]) == "viet nam" {
		parts = parts[:len(parts)-1]
	}
	normalizedAddress := " " + normalizeArea(address) + " "
	var best float64
	for _, part := range strings.FieldsFunc(area, areaSeparator) {
		name, level := areaName(part)
		if name == "" || !strings.Contains(normalizedAddress, " "+name+" ") {
			continue
		}
		for i, addressPart := range parts {
			addressName, addressLevel := areaName(addressPart)
			if addressName == name && level != 25 && addressLevel != 25 &&
				(level == 40 || addressLevel == 40 || i < len(parts)-1) {
				return 40
			}
		}
		if level == 40 && strings.Contains(normalizedAddress, " "+normalizeArea(part)+" ") {
			return 40
		}
		if strings.ContainsFunc(name, unicode.IsLetter) {
			best = 25
		}
	}
	return best
}

func areaSeparator(r rune) bool {
	return r == ',' || r == ';' || r == '/' || r == '|'
}

func areaName(value string) (string, int) {
	value = normalizeArea(value)
	for _, prefix := range []string{"quan ", "huyen ", "phuong ", "xa ", "thi tran ", "thi xa "} {
		if name, found := strings.CutPrefix(value, prefix); found {
			return name, 40
		}
	}
	for _, prefix := range []string{"thanh pho ", "tinh ", "tp "} {
		if name, found := strings.CutPrefix(value, prefix); found {
			return name, 25
		}
	}
	return value, 0
}

func normalizeArea(value string) string {
	stripped := strings.Map(func(r rune) rune {
		switch {
		case unicode.Is(unicode.Mn, r):
			return -1
		case r == 'đ':
			return 'd'
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			return r
		default:
			return ' '
		}
	}, norm.NFD.String(strings.ToLower(value)))
	return strings.Join(strings.Fields(stripped), " ")
}
