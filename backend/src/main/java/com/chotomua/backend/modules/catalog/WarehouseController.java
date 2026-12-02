package com.chotomua.backend.modules.catalog;

import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import com.chotomua.backend.common.config.CacheConfig;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/catalog/warehouses")
public class WarehouseController {

    private final WarehouseService warehouseService;

    public WarehouseController(WarehouseService warehouseService) {
        this.warehouseService = warehouseService;
    }

    @GetMapping
    @Cacheable(cacheNames = CacheConfig.WAREHOUSES, key = "'all'")
    public List<WarehouseResponse> list() {
        return warehouseService.list().stream().map(WarehouseResponse::from).toList();
    }

    @GetMapping("/{id}")
    public WarehouseResponse get(@PathVariable UUID id) {
        return WarehouseResponse.from(warehouseService.get(id));
    }

    @CacheEvict(cacheNames = CacheConfig.WAREHOUSES, allEntries = true)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WarehouseResponse create(@Valid @RequestBody WarehouseRequest request) {
        return WarehouseResponse.from(warehouseService.create(request));
    }

    @CacheEvict(cacheNames = CacheConfig.WAREHOUSES, allEntries = true)
    @PutMapping("/{id}")
    public WarehouseResponse update(@PathVariable UUID id, @Valid @RequestBody WarehouseRequest request) {
        return WarehouseResponse.from(warehouseService.update(id, request));
    }

    @CacheEvict(cacheNames = CacheConfig.WAREHOUSES, allEntries = true)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        warehouseService.delete(id);
    }

    public record WarehouseRequest(
            @NotBlank @Size(max = 255) String name,
            @Size(max = 500) String address) {
    }

    public record WarehouseResponse(UUID id, String name, String address) {
        static WarehouseResponse from(Warehouse warehouse) {
            return new WarehouseResponse(warehouse.getId(), warehouse.getName(), warehouse.getAddress());
        }
    }
}
