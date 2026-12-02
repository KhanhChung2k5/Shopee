package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.InventoryStock;
import com.chotomua.backend.modules.catalog.Product;
import com.chotomua.backend.modules.catalog.ProductVariant;
import java.util.UUID;

/** One stock row, with the product it belongs to so the warehouse screen shows more than a SKU. */
public record StockResponse(UUID id, UUID variantId, String sku, UUID warehouseId, String warehouseName,
                            int quantity, int reservedQuantity, int availableQuantity,
                            UUID productId, String productName, String imageUrl, tools.jackson.databind.JsonNode attributes) {
    public static StockResponse from(InventoryStock stock) {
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
