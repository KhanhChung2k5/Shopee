package com.chotomua.backend.modules.catalog;

import org.springframework.cache.annotation.CacheEvict;
import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.identity.Employee;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/catalog/goods-receipts")
public class GoodsReceiptController {

    private final GoodsReceiptService goodsReceiptService;

    public GoodsReceiptController(GoodsReceiptService goodsReceiptService) {
        this.goodsReceiptService = goodsReceiptService;
    }

    @GetMapping
    public List<GoodsReceiptResponse> list() {
        return goodsReceiptService.list();
    }

    @GetMapping("/{id}")
    public GoodsReceiptResponse get(@PathVariable UUID id) {
        return goodsReceiptService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public GoodsReceiptResponse create(@Valid @RequestBody CreateGoodsReceiptRequest request,
                                       Authentication authentication) {
        return goodsReceiptService.create(request, authentication);
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS, CacheConfig.MANAGEMENT_REPORTS}, allEntries = true)
    @PostMapping("/{id}/approve")
    public GoodsReceiptResponse approve(@PathVariable UUID id, Authentication authentication) {
        return goodsReceiptService.approve(id, authentication);
    }

    @PostMapping("/{id}/reject")
    public GoodsReceiptResponse reject(@PathVariable UUID id, Authentication authentication) {
        return goodsReceiptService.reject(id, authentication);
    }

    public record CreateGoodsReceiptRequest(
            @NotNull UUID warehouseId,
            @Size(max = 255) String supplierName,
            @NotEmpty List<@Valid GoodsReceiptItemRequest> items) {
    }

    public record GoodsReceiptItemRequest(
            @NotNull UUID variantId,
            @NotNull @Positive Integer quantity,
            @NotNull @DecimalMin("0.0") BigDecimal unitCost) {
    }

    public record GoodsReceiptResponse(UUID id, String code, UUID employeeId, UUID warehouseId,
                                       String warehouseName, String supplierName, String status,
                                       OffsetDateTime receivedAt, BigDecimal totalCost,
                                       List<GoodsReceiptItemResponse> items, UUID createdByUserId, String createdByName,
                                       String decidedByName, OffsetDateTime decidedAt) {
        static GoodsReceiptResponse from(GoodsReceipt receipt) {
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

    public record GoodsReceiptItemResponse(UUID id, UUID variantId, String sku, String productName, Integer quantity,
                                            BigDecimal unitCost, BigDecimal lineTotal) {
        static GoodsReceiptItemResponse from(GoodsReceiptItem item) {
            return new GoodsReceiptItemResponse(item.getId(), item.getVariant().getId(), item.getVariant().getSku(),
                    item.getVariant().getProduct().getName(), item.getQuantity(), item.getUnitCost(), item.getLineTotal());
        }
    }
}
