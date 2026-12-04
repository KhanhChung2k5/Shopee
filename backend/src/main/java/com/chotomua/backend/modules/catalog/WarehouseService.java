package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.modules.catalog.dto.WarehouseResponse;
import com.chotomua.backend.modules.catalog.dto.WarehouseRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class WarehouseService {
    private final WarehouseRepository warehouses;
    public WarehouseService(WarehouseRepository warehouses) { this.warehouses = warehouses; }
    @Transactional(readOnly = true) public List<WarehouseResponse> list() { return warehouses.findAll().stream().map(WarehouseResponse::from).toList(); }
    @Transactional(readOnly = true) public WarehouseResponse get(UUID id) { return WarehouseResponse.from(find(id)); }
    public WarehouseResponse create(WarehouseRequest request) {
        Warehouse warehouse = new Warehouse(request.name().trim());
        warehouse.setAddress(trimToNull(request.address()));
        return WarehouseResponse.from(warehouses.save(warehouse));
    }
    public WarehouseResponse update(UUID id, WarehouseRequest request) {
        Warehouse warehouse = find(id);
        warehouse.setName(request.name().trim());
        warehouse.setAddress(trimToNull(request.address()));
        return WarehouseResponse.from(warehouses.save(warehouse));
    }
    public void delete(UUID id) { warehouses.delete(find(id)); }
    private Warehouse find(UUID id) { return warehouses.findById(id).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy kho: " + id)); }
    private String trimToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
