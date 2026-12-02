package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.GoodsReceipt;
import com.chotomua.backend.modules.identity.Employee;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record GoodsReceiptResponse(UUID id, String code, UUID employeeId, UUID warehouseId,
                                   String warehouseName, String supplierName, String status,
                                   OffsetDateTime receivedAt, BigDecimal totalCost,
                                   List<GoodsReceiptItemResponse> items, UUID createdByUserId, String createdByName,
                                   String decidedByName, OffsetDateTime decidedAt) {
    public static GoodsReceiptResponse from(GoodsReceipt receipt) {
        List<GoodsReceiptItemResponse> items = receipt.getItems().stream()
                .map(GoodsReceiptItemResponse::from).toList();
        BigDecimal total = items.stream().map(GoodsReceiptItemResponse::lineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Employee decider = receipt.getDecidedBy();
        return new GoodsReceiptResponse(receipt.getId(), receipt.getCode(), receipt.getEmployee().getId(),
                receipt.getWarehouse().getId(), receipt.getWarehouse().getName(), receipt.getSupplierName(),
                receipt.getStatus(), receipt.getReceivedAt(), total, items,
                receipt.getEmployee().getUser() == null ? null : receipt.getEmployee().getUser().getId(), nameOf(receipt.getEmployee()),
                decider == null ? null : nameOf(decider), receipt.getDecidedAt());
    }

    private static String nameOf(Employee employee) {
        return employee.getUser() == null ? null : employee.getUser().getFullName();
    }
}
