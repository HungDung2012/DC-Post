package usecase

import (
	"math"
	"slices"
	"strings"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func SelectNearestWarehouse(warehouses []domain.Warehouse, lat, lng *float64, address string) *domain.Warehouse {
	var nearest *domain.Warehouse
	bestDistance := math.Inf(1)
	bestAddress := -1
	normalized := normalizeArea(address)
	tokens := make(map[string]bool)
	for _, token := range strings.Fields(normalized) {
		tokens[token] = true
	}
	for _, wh := range warehouses {
		distance := math.Inf(1)
		score := 0
		if usableCoordinates(lat, lng) && usableCoordinates(wh.Latitude, wh.Longitude) {
			distance = haversineKM(*lat, *lng, *wh.Latitude, *wh.Longitude)
		} else {
			region := normalizeArea(wh.RegionCode)
			if region != "" && strings.Contains(" "+normalized+" ", " "+region+" ") {
				score += 100
			}
			seen := make(map[string]bool)
			for _, token := range strings.Fields(normalizeArea(wh.Address)) {
				if tokens[token] && !seen[token] {
					score++
					seen[token] = true
				}
			}
			score += int(areaMatchScore(wh.Address, address))
		}
		if nearest == nil || distance < bestDistance || (distance == bestDistance &&
			(score > bestAddress || (score == bestAddress && wh.ID < nearest.ID))) {
			nearest, bestDistance, bestAddress = &wh, distance, score
		}
	}
	return nearest
}

func usableCoordinates(lat, lng *float64) bool {
	return lat != nil && lng != nil && math.Abs(*lat) <= 90 && math.Abs(*lng) <= 180
}

func PlanTransferRoute(warehouses []domain.Warehouse, originWarehouseID, destWarehouseID int) ([]int, error) {
	byID := make(map[int]domain.Warehouse, len(warehouses))
	var hubs []domain.Warehouse
	for _, wh := range warehouses {
		byID[wh.ID] = wh
		if wh.WarehouseType == "HUB" {
			hubs = append(hubs, wh)
		}
	}
	if _, ok := byID[originWarehouseID]; !ok {
		return nil, apperror.ErrResourceNotFound
	}
	if _, ok := byID[destWarehouseID]; !ok {
		return nil, apperror.ErrResourceNotFound
	}
	if originWarehouseID == destWarehouseID {
		return []int{originWarehouseID}, nil
	}

	type edge struct {
		to     int
		weight float64
	}
	graph := make(map[int][]edge, len(warehouses))
	connect := func(a, b domain.Warehouse) {
		weight := 50.0
		if usableCoordinates(a.Latitude, a.Longitude) && usableCoordinates(b.Latitude, b.Longitude) {
			weight = haversineKM(*a.Latitude, *a.Longitude, *b.Latitude, *b.Longitude)
		}
		graph[a.ID] = append(graph[a.ID], edge{b.ID, weight})
		graph[b.ID] = append(graph[b.ID], edge{a.ID, weight})
	}
	for _, wh := range warehouses {
		if wh.WarehouseType == "BRANCH" && wh.ParentHubID != nil {
			if parent, ok := byID[*wh.ParentHubID]; ok && parent.WarehouseType == "HUB" {
				connect(wh, parent)
			}
		}
	}
	for i, hub := range hubs {
		for _, other := range hubs[i+1:] {
			connect(hub, other)
		}
	}

	// A dense hub graph makes a linear scan of tentative distances sufficient.
	distances := map[int]float64{originWarehouseID: 0}
	previous := make(map[int]int)
	visited := make(map[int]bool)
	for {
		var current int
		shortest := math.Inf(1)
		for id, distance := range distances {
			if !visited[id] && (distance < shortest || (distance == shortest && id < current)) {
				current, shortest = id, distance
			}
		}
		if math.IsInf(shortest, 1) {
			return []int{originWarehouseID, destWarehouseID}, nil
		}
		if current == destWarehouseID {
			path := []int{current}
			for current != originWarehouseID {
				current = previous[current]
				path = append(path, current)
			}
			slices.Reverse(path)
			return path, nil
		}
		visited[current] = true
		for _, edge := range graph[current] {
			distance := shortest + edge.weight
			if existing, ok := distances[edge.to]; !ok || distance < existing {
				distances[edge.to] = distance
				previous[edge.to] = current
			}
		}
	}
}

func BuildTransferLegs(shipmentID int, warehousePath []int, _ *int) []domain.ShipmentTransferLeg {
	// The trip to the first warehouse has no warehouse of origin.
	legs := make([]domain.ShipmentTransferLeg, 0, max(0, len(warehousePath)-1))
	for i := 1; i < len(warehousePath); i++ {
		legs = append(legs, domain.ShipmentTransferLeg{
			ShipmentID: shipmentID, SequenceNo: i, LegType: domain.LegWarehouseTransfer,
			FromWarehouseID: &warehousePath[i-1], ToWarehouseID: &warehousePath[i], Status: domain.LegPlanned,
		})
	}
	return legs
}
