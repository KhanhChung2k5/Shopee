package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.Warehouse;
import java.util.UUID;

public record WarehouseResponse(UUID id, String name, String address) {
    public static WarehouseResponse from(Warehouse warehouse) {
        return new WarehouseResponse(warehouse.getId(), warehouse.getName(), warehouse.getAddress());
    }
}
