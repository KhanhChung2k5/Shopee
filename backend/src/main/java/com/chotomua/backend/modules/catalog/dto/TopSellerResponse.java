package com.chotomua.backend.modules.catalog.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record TopSellerResponse(UUID productId, String name, BigDecimal price, long soldQuantity,
                                String imageUrl) {
}
