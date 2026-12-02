package com.chotomua.backend.modules.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record ProductVariantRequest(
        @NotNull UUID productId,
        @NotBlank @Size(max = 100)
        @Pattern(regexp = ProductVariantRequest.SKU_PATTERN, message = ProductVariantRequest.SKU_MESSAGE) String sku,
        JsonNode attributes,
        @NotNull @DecimalMin(value = "0.0", inclusive = true) BigDecimal price,
        @DecimalMin(value = "0.0", inclusive = true) BigDecimal comparePrice,
        @Size(max = 500) String imageUrl,
        @Pattern(regexp = "active|inactive") @Size(max = 20) String status) {

    /**
     * SKU convention: upper-case blocks joined by dashes, read left to right as platform – kind – item – version,
     * e.g. PS5-GAME-SPIDERMAN2, PS5-CTL-DS-EDGE, PS5-ACC-COVER-RED. Kind is GAME (game disc), CTL (controller) or ACC (accessory).
     */
    public static final String SKU_PATTERN = "[A-Za-z0-9]+(-[A-Za-z0-9]+){2,}";
    public static final String SKU_MESSAGE = "SKU gồm các khối chữ in hoa/số nối bằng dấu gạch ngang: NỀN TẢNG-LOẠI-TÊN, ví dụ PS5-GAME-SPIDERMAN2";
}
