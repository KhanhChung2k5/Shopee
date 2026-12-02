package com.chotomua.backend.modules.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.util.UUID;

public record GoodsReceiptItemRequest(
        @NotNull UUID variantId,
        @NotNull @Positive Integer quantity,
        @NotNull @DecimalMin("0.0") BigDecimal unitCost) {
}
