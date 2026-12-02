package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.ProductVariant;
import java.math.BigDecimal;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record VariantDetails(UUID id, String sku, JsonNode attributes, BigDecimal price,
                             BigDecimal comparePrice, String imageUrl, int availableQuantity) {
    public static VariantDetails from(ProductVariant variant, int availableQuantity) {
        return new VariantDetails(variant.getId(), variant.getSku(), variant.getAttributes(),
                variant.getPrice(), variant.getComparePrice(), variant.getImageUrl(), availableQuantity);
    }
}
