package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.InventoryMovement;
import com.chotomua.backend.modules.catalog.InventoryStock;
import java.time.OffsetDateTime;
import java.util.UUID;

public record MovementResponse(UUID id, UUID stockId, UUID variantId, String sku, UUID warehouseId,
                               String type, int quantity, UUID orderId, UUID goodsReceiptId,
                               OffsetDateTime occurredAt) {
    public static MovementResponse from(InventoryMovement movement) {
        InventoryStock stock = movement.getStock();
        return new MovementResponse(movement.getId(), stock.getId(), stock.getVariant().getId(),
                stock.getVariant().getSku(), stock.getWarehouse().getId(), movement.getType(),
                movement.getQuantity(), movement.getOrderId(), movement.getGoodsReceiptId(),
                movement.getOccurredAt());
    }
}
