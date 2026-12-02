package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.catalog.dto.WarehouseRequest;
import com.chotomua.backend.modules.catalog.dto.WarehouseResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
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

}
