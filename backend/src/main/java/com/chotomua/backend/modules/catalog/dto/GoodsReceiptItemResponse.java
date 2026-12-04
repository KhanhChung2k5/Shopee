package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.GoodsReceiptItem;
import java.math.BigDecimal;
import java.util.UUID;

public record GoodsReceiptItemResponse(UUID id, UUID variantId, String sku, String productName, Integer quantity,
                                        BigDecimal unitCost, BigDecimal lineTotal) {
    public static GoodsReceiptItemResponse from(GoodsReceiptItem item) {
        return new GoodsReceiptItemResponse(item.getId(), item.getVariant().getId(), item.getVariant().getSku(),
                item.getVariant().getProduct().getName(), item.getQuantity(), item.getUnitCost(), item.getLineTotal());
    }
}
