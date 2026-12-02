package com.chotomua.backend.modules.catalog.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.UUID;

public record ExportStockRequest(@NotNull UUID variantId, @NotNull UUID warehouseId,
                                 @NotNull @Positive Integer quantity) {
}
