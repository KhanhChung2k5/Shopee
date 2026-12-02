package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.modules.identity.Employee;
import com.chotomua.backend.modules.identity.EmployeeRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class GoodsReceiptService {

    private final GoodsReceiptRepository receipts;
    private final EmployeeRepository employees;
    private final WarehouseRepository warehouses;
    private final ProductVariantRepository variants;
    private final InventoryStockService inventoryStockService;

    public GoodsReceiptService(GoodsReceiptRepository receipts, EmployeeRepository employees,
                               WarehouseRepository warehouses, ProductVariantRepository variants,
                               InventoryStockService inventoryStockService) {
        this.receipts = receipts;
        this.employees = employees;
        this.warehouses = warehouses;
        this.variants = variants;
        this.inventoryStockService = inventoryStockService;
    }

    @Transactional(readOnly = true)
    public List<GoodsReceiptController.GoodsReceiptResponse> list() {
        return receipts.findAllByOrderByReceivedAtDesc().stream()
                .map(GoodsReceiptController.GoodsReceiptResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public GoodsReceiptController.GoodsReceiptResponse get(UUID id) {
        return GoodsReceiptController.GoodsReceiptResponse.from(find(id));
    }

    public GoodsReceiptController.GoodsReceiptResponse create(
            GoodsReceiptController.CreateGoodsReceiptRequest request, Authentication authentication) {
        UUID userId = UUID.fromString(authentication.getName());
        Employee employee = employees.findByUserId(userId)
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy hồ sơ nhân viên của tài khoản hiện tại."));
        Warehouse warehouse = warehouses.findById(request.warehouseId())
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy kho: " + request.warehouseId()));

        String code = "GR-" + LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE) + "-"
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        GoodsReceipt receipt = new GoodsReceipt(code, employee, warehouse, trimToNull(request.supplierName()));
        for (GoodsReceiptController.GoodsReceiptItemRequest itemRequest : request.items()) {
            ProductVariant variant = variants.findById(itemRequest.variantId())
                    .orElseThrow(() -> new CatalogNotFoundException(
                            "Không tìm thấy biến thể sản phẩm: " + itemRequest.variantId()));
            if (!"active".equals(variant.getStatus())) {
                throw new IllegalArgumentException("Không thể nhập kho cho biến thể đang ngừng bán: " + variant.getSku());
            }
            receipt.addItem(new GoodsReceiptItem(variant, itemRequest.quantity(), itemRequest.unitCost()));
        }
        return GoodsReceiptController.GoodsReceiptResponse.from(receipts.save(receipt));
    }

    public GoodsReceiptController.GoodsReceiptResponse approve(UUID id, Authentication authentication) {
        GoodsReceipt receipt = receipts.findByIdForUpdate(id)
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy phiếu nhập: " + id));
        Employee approver = requireDecider(receipt, authentication);
        List<InventoryStockService.ImportLine> importLines = receipt.getItems().stream()
                .map(item -> new InventoryStockService.ImportLine(item.getVariant(), item.getQuantity()))
                .toList();
        inventoryStockService.importForReceipt(receipt.getId(), receipt.getWarehouse(), importLines);
        receipt.decide("approved", approver);
        return GoodsReceiptController.GoodsReceiptResponse.from(receipts.save(receipt));
    }

    public GoodsReceiptController.GoodsReceiptResponse reject(UUID id, Authentication authentication) {
        GoodsReceipt receipt = receipts.findByIdForUpdate(id)
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy phiếu nhập: " + id));
        receipt.decide("rejected", requireDecider(receipt, authentication));
        return GoodsReceiptController.GoodsReceiptResponse.from(receipts.save(receipt));
    }

    private Employee requireDecider(GoodsReceipt receipt, Authentication authentication) {
        requirePending(receipt);
        Employee decider = employees.findByUserId(UUID.fromString(authentication.getName()))
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy hồ sơ nhân viên của tài khoản hiện tại."));
        if (decider.getId().equals(receipt.getEmployee().getId())) {
            throw new IllegalArgumentException("Người lập phiếu không được tự duyệt hoặc từ chối phiếu nhập của mình.");
        }
        return decider;
    }

    private GoodsReceipt find(UUID id) {
        return receipts.findById(id)
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy phiếu nhập: " + id));
    }

    private void requirePending(GoodsReceipt receipt) {
        if (!"pending".equals(receipt.getStatus())) {
            throw new IllegalArgumentException("Chỉ phiếu nhập đang chờ duyệt mới được duyệt hoặc từ chối.");
        }
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }
}
