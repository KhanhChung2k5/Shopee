package com.chotomua.backend.modules.order.dto;

import java.util.UUID;

/** Warehouse receives a returned item: put it back in stock (and where) or not. */
public record ReceiveReturnRequest(boolean restock, UUID warehouseId) {
}
