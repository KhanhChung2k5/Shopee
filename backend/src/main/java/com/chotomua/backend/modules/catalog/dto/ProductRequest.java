package com.chotomua.backend.modules.catalog.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record ProductRequest(
        @NotBlank @Size(max = 255) String name,
        UUID categoryId,
        @Size(max = 255) String brandName,
        String description,
        @jakarta.validation.constraints.Pattern(regexp = "draft|published") @Size(max = 20) String status,
        @jakarta.validation.constraints.Pattern(regexp = "game_disc|controller|accessory")
        @Size(max = 20) String productType,
        JsonNode platforms,
        @Size(max = 255) String publisher,
        @Size(max = 100) String genre,
        @Size(max = 10) String ageRating,
        LocalDate releaseDate,
        @jakarta.validation.constraints.Pattern(regexp = "wired|wireless|bluetooth")
        @Size(max = 20) String connectionType,
        @jakarta.validation.constraints.PositiveOrZero Integer warrantyMonths,
        @Size(max = 100) String originCountry,
        List<@Size(max = 500) String> imageUrls) {
}
