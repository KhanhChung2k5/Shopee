package com.chotomua.backend.modules.catalog.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record CreateGoodsReceiptRequest(
        @NotNull UUID warehouseId,
        @Size(max = 255) String supplierName,
        @NotEmpty List<@Valid GoodsReceiptItemRequest> items) {
}
