package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.Product;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record ProductDetails(UUID id, UUID categoryId, String name, String brandName, String description,
                             String productType, JsonNode platforms, String publisher, String genre,
                             String ageRating, LocalDate releaseDate, String connectionType,
                             Integer warrantyMonths, String originCountry, JsonNode imageUrls, List<VariantDetails> variants) {
    public static ProductDetails from(Product product, List<VariantDetails> variants) {
        return new ProductDetails(product.getId(),
                product.getCategory() == null ? null : product.getCategory().getId(), product.getName(),
                product.getBrandName(), product.getDescription(), product.getProductType(),
                product.getPlatforms(), product.getPublisher(), product.getGenre(), product.getAgeRating(),
                product.getReleaseDate(), product.getConnectionType(), product.getWarrantyMonths(),
                product.getOriginCountry(), product.getImageUrls(), variants);
    }
}
