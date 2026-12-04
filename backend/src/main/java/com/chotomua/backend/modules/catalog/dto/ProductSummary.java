package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.Product;
import com.chotomua.backend.modules.catalog.ProductVariant;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

public record ProductSummary(UUID id, UUID categoryId, String name, String brandName,
                             String productType, JsonNode platforms, JsonNode imageUrls,
                             BigDecimal price, BigDecimal comparePrice,
                             long soldCount, Double ratingAverage, long ratingCount) {
    public static ProductSummary from(Product product, List<ProductVariant> variants, SalesStats stats) {
        ProductVariant lowest = variants.stream()
                .min(java.util.Comparator.comparing(ProductVariant::getPrice)).orElse(null);
        return new ProductSummary(product.getId(),
                product.getCategory() == null ? null : product.getCategory().getId(), product.getName(),
                product.getBrandName(), product.getProductType(), product.getPlatforms(),
                displayImages(product, lowest),
                lowest == null ? null : lowest.getPrice(), lowest == null ? null : lowest.getComparePrice(),
                stats.soldCount(), stats.ratingAverage(), stats.ratingCount());
    }

    private static JsonNode displayImages(Product product, ProductVariant lowest) {
        JsonNode productImages = product.getImageUrls();
        if (productImages != null && productImages.isArray() && productImages.size() > 0) {
            return productImages;
        }
        if (lowest != null && lowest.getImageUrl() != null && !lowest.getImageUrl().isBlank()) {
            return JsonNodeFactory.instance.arrayNode().add(lowest.getImageUrl());
        }
        return productImages;
    }
}
