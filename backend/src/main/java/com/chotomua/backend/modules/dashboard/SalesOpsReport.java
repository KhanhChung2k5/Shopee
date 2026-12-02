package com.chotomua.backend.modules.dashboard;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Doanh thu, Thu vs Chi và vận hành đơn trong kỳ (đơn tính theo ngày tạo, giờ Việt Nam).
 * GMV = subtotal; doanh thu thuần sản phẩm = subtotal − discount; số thu = total (gồm phí ship).
 * importExpense = tổng giá trị phiếu nhập đã duyệt trong kỳ; netCashFlow = collected − importExpense − refundedAmount.
 */
public record SalesOpsReport(
        LocalDate from,
        LocalDate to,
        BigDecimal gmv,
        BigDecimal netProduct,
        BigDecimal collected,
        BigDecimal refundedAmount,
        long refundCount,
        long orders,
        BigDecimal aov,
        long deliveredOrders,
        long refundedOrders,
        BigDecimal refundRatePct,
        BigDecimal priorNetProduct,
        BigDecimal yoyPct,
        BigDecimal importExpense,
        BigDecimal netCashFlow,
        List<Month> months,
        List<ProductType> byProductType,
        List<CategoryRow> byCategory,
        List<CategoryDay> categoryDays,
        List<OrderDay> orderDays,
        List<ProductDay> productDays,
        List<ProductMonth> productMonths,
        List<PaymentSlice> payments,
        List<RefundReason> refundReasons,
        List<Stage> stages
) {
    /** Một tháng: ba lớp tiền, AOV và Thu–Chi (importExpense, refunds). */
    public record Month(
            String month,
            BigDecimal gmv,
            BigDecimal netProduct,
            BigDecimal collected,
            long orders,
            BigDecimal aov,
            BigDecimal importExpense,
            BigDecimal refunds
    ) {}

    /** Giá trị hàng theo loại (line_total, chưa phân bổ giảm giá hoá đơn). AOV = giá trị loại đó / số đơn có loại đó. */
    public record ProductType(String productType, BigDecimal merchandise, long orders, BigDecimal aov) {}

    /** Doanh thu theo danh mục (categories) trong kỳ. */
    public record CategoryRow(String categoryId, String categoryName, BigDecimal revenue, long orders, long units,
                              BigDecimal aov, BigDecimal sharePct) {}

    /** Doanh thu theo ngày của ba loại sản phẩm (cùng định nghĩa với {@link ProductType}) để frontend chia Quý → Tháng → Tuần. */
    public record CategoryDay(LocalDate day, String productType, BigDecimal revenue, long orders, long units) {}

    /** Số đơn khác nhau trong ngày ở {@link CategoryDay}: một đơn có nhiều loại chỉ đếm một lần. */
    public record OrderDay(LocalDate day, long orders) {}

    /** Từng sản phẩm (gộp các phân loại) trong {@link CategoryDay}, để bảng chi tiết cộng theo mốc đang chọn. */
    public record ProductDay(LocalDate day, UUID productId, String productName, String productType,
                             BigDecimal revenue, long orders, long units) {}

    /** Từng sản phẩm theo tháng (YYYY-MM) từ trước đến nay, không theo khoảng ngày, để so quý, tháng và các năm. */
    public record ProductMonth(String month, UUID productId, String productName, String productType,
                               BigDecimal revenue, long units) {}

    /** Một ô method × status của payments checkout. */
    public record PaymentSlice(String method, String status, long count, BigDecimal amount) {}

    /** Hoàn đã chuyển (status = refunded), gom theo kind và nguyên văn reason. */
    public record RefundReason(String kind, String reason, long count, BigDecimal amount) {}

    /** Thời gian trung bình giữa hai mốc sớm nhất trên order_status_histories, chỉ đơn đã giao. */
    public record Stage(String fromStatus, String toStatus, BigDecimal avgHours, long orders) {}
}
