package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.ProductVariant;
import java.math.BigDecimal;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record ProductVariantResponse(UUID id, UUID productId, String productName, String sku, JsonNode attributes,
                                     BigDecimal price, BigDecimal comparePrice, String imageUrl, String status) {
    public static ProductVariantResponse from(ProductVariant variant) {
        return new ProductVariantResponse(variant.getId(), variant.getProduct().getId(), variant.getProduct().getName(),
                variant.getSku(), variant.getAttributes(), variant.getPrice(), variant.getComparePrice(),
                variant.getImageUrl(), variant.getStatus());
    }
}
