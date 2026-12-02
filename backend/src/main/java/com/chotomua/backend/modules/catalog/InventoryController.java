package com.chotomua.backend.modules.catalog;

import org.springframework.cache.annotation.CacheEvict;
import com.chotomua.backend.common.config.CacheConfig;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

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

    public record SetStockRequest(@NotNull @PositiveOrZero Integer quantity) {
    }

    public record ExportStockRequest(@NotNull UUID variantId, @NotNull UUID warehouseId,
                                     @NotNull @Positive Integer quantity) {
    }

    /** One stock row, with the product it belongs to so the warehouse screen shows more than a SKU. */
    public record StockResponse(UUID id, UUID variantId, String sku, UUID warehouseId, String warehouseName,
                                int quantity, int reservedQuantity, int availableQuantity,
                                UUID productId, String productName, String imageUrl, tools.jackson.databind.JsonNode attributes) {
        static StockResponse from(InventoryStock stock) {
            ProductVariant variant = stock.getVariant();
            Product product = variant.getProduct();
            String image = variant.getImageUrl() != null && !variant.getImageUrl().isBlank() ? variant.getImageUrl()
                    : product.getImageUrls() != null && product.getImageUrls().isArray() && !product.getImageUrls().isEmpty()
                    ? product.getImageUrls().get(0).asString() : null;
            return new StockResponse(stock.getId(), variant.getId(), variant.getSku(),
                    stock.getWarehouse().getId(), stock.getWarehouse().getName(), stock.getQuantity(),
                    stock.getReservedQuantity(), stock.getQuantity() - stock.getReservedQuantity(),
                    product.getId(), product.getName(), image, variant.getAttributes());
        }
    }

    public record MovementResponse(UUID id, UUID stockId, UUID variantId, String sku, UUID warehouseId,
                                   String type, int quantity, UUID orderId, UUID goodsReceiptId,
                                   OffsetDateTime occurredAt) {
        static MovementResponse from(InventoryMovement movement) {
            InventoryStock stock = movement.getStock();
            return new MovementResponse(movement.getId(), stock.getId(), stock.getVariant().getId(),
                    stock.getVariant().getSku(), stock.getWarehouse().getId(), movement.getType(),
                    movement.getQuantity(), movement.getOrderId(), movement.getGoodsReceiptId(),
                    movement.getOccurredAt());
        }
    }
}
