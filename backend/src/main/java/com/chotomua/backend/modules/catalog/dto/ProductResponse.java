package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.Product;
import java.time.LocalDate;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record ProductResponse(UUID id, UUID categoryId, String brandName, String name,
                              String description, String status, String productType, JsonNode platforms,
                              String publisher, String genre, String ageRating, LocalDate releaseDate,
                              String connectionType, Integer warrantyMonths, String originCountry, JsonNode imageUrls) {
    public static ProductResponse from(Product product) {
        return new ProductResponse(product.getId(),
                product.getCategory() == null ? null : product.getCategory().getId(),
                product.getBrandName(), product.getName(), product.getDescription(), product.getStatus(),
                product.getProductType(), product.getPlatforms(), product.getPublisher(), product.getGenre(),
                product.getAgeRating(), product.getReleaseDate(), product.getConnectionType(),
                product.getWarrantyMonths(), product.getOriginCountry(), product.getImageUrls());
    }
}
