package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.catalog.dto.ExportStockRequest;
import com.chotomua.backend.modules.catalog.dto.MovementResponse;
import com.chotomua.backend.modules.catalog.dto.SetStockRequest;
import com.chotomua.backend.modules.catalog.dto.StockResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalog/inventory")
public class InventoryController {

    private final InventoryStockService inventoryStockService;

    public InventoryController(InventoryStockService inventoryStockService) {
        this.inventoryStockService = inventoryStockService;
    }

    @GetMapping("/stocks")
    public List<StockResponse> listStocks(@RequestParam(required = false) UUID warehouseId,
                                          @RequestParam(required = false) UUID variantId) {
        return inventoryStockService.listStocks(warehouseId, variantId).stream().map(StockResponse::from).toList();
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS, CacheConfig.MANAGEMENT_REPORTS}, allEntries = true)
    @PutMapping("/stocks/{variantId}/{warehouseId}")
    public StockResponse setStock(@PathVariable UUID variantId, @PathVariable UUID warehouseId,
                                  @Valid @RequestBody SetStockRequest request) {
        return StockResponse.from(inventoryStockService.setStock(variantId, warehouseId, request.quantity()));
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS, CacheConfig.MANAGEMENT_REPORTS}, allEntries = true)
    @PostMapping("/exports")
    public StockResponse exportStock(@Valid @RequestBody ExportStockRequest request) {
        return StockResponse.from(inventoryStockService.exportFromWarehouse(
                request.variantId(), request.warehouseId(), request.quantity()));
    }

    @GetMapping("/stocks/{stockId}/movements")
    public List<MovementResponse> movements(@PathVariable UUID stockId) {
        return inventoryStockService.movements(stockId).stream()
                .map(MovementResponse::from).toList();
    }

}
