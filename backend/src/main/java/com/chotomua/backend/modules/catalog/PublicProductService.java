package com.chotomua.backend.modules.catalog;

import jakarta.persistence.EntityManager;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class PublicProductService {

    private final ProductRepository products;
    private final ProductVariantRepository variants;
    private final InventoryStockRepository stocks;
    private final CategoryRepository categories;
    private final EntityManager entityManager;

    public PublicProductService(ProductRepository products, ProductVariantRepository variants,
                                InventoryStockRepository stocks, CategoryRepository categories,
                                EntityManager entityManager) {
        this.products = products;
        this.variants = variants;
        this.stocks = stocks;
        this.categories = categories;
        this.entityManager = entityManager;
    }

    public List<PublicProductController.TopSellerResponse> topSellers(int limit) {
        int boundedLimit = Math.max(1, Math.min(limit, 20));
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT p.id, p.name, MIN(pv.price), SUM(oi.quantity) AS total_qty, p.image_urls ->> 0 "
              + "FROM order_items oi "
              + "JOIN orders o ON o.id = oi.order_id "
              + "JOIN product_variants pv ON pv.id = oi.variant_id "
              + "JOIN products p ON p.id = pv.product_id "
              + "WHERE o.status <> 'cancelled' "
              + "GROUP BY p.id, p.name "
              + "ORDER BY total_qty DESC LIMIT :limit")
                .setParameter("limit", boundedLimit)
                .getResultList();
        return rows.stream().map(row -> new PublicProductController.TopSellerResponse(
                (UUID) row[0], (String) row[1],
                (BigDecimal) row[2], ((Number) row[3]).longValue(), (String) row[4]
        )).toList();
    }

    public PublicProductController.PageResponse<PublicProductController.ProductSummary> list(
            UUID categoryId, String brandName, String productType, String search, int page, int size) {
        validatePage(page, size);
        Pageable pageable = PageRequest.of(page, size);
        Page<Product> result = categoryId == null
                ? products.findPublishedProducts(null, normalize(brandName), normalize(productType),
                        normalize(search), pageable)
                : products.findPublishedProductsInCategories(categoryTree(categoryId), normalize(brandName),
                        normalize(productType), normalize(search), pageable);
        List<UUID> productIds = result.getContent().stream().map(Product::getId).toList();
        Map<UUID, List<ProductVariant>> variantsByProduct = productIds.isEmpty() ? Map.of()
                : variants.findByProduct_IdInAndStatus(productIds, "active").stream()
                    .collect(Collectors.groupingBy(variant -> variant.getProduct().getId()));
        return toPageResponse(result);
    }

    public PublicProductController.PageResponse<PublicProductController.ProductSummary> inScope(
            List<String> types, List<UUID> ids, String search, int page, int size) {
        List<String> typeList = types == null ? List.of() : types.stream()
                .filter(type -> type != null && !type.isBlank()).toList();
        List<UUID> idList = ids == null ? List.of() : ids;
        if (typeList.isEmpty() && idList.isEmpty()) {
            return list(null, null, null, search, page, size);
        }
        validatePage(page, size);
        if (typeList.size() + idList.size() > 300) {
            throw new IllegalArgumentException("Quá nhiều loại hoặc sản phẩm trong phạm vi.");
        }
        Page<Product> result = products.findPublishedInScope(
                typeList.isEmpty() ? List.of("__no_type__") : typeList,
                idList.isEmpty() ? List.of(new UUID(0, 0)) : idList,
                normalize(search), PageRequest.of(page, size));
        return toPageResponse(result);
    }

    public PublicProductController.ProductDetails get(UUID id) {
        Product product = products.findByIdAndStatus(id, "published")
                .orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy sản phẩm đang bán: " + id));

        List<ProductVariant> activeVariants = variants.findByProduct_IdAndStatus(id, "active");
        List<UUID> variantIds = activeVariants.stream().map(ProductVariant::getId).toList();
        Map<UUID, Integer> availableByVariant = variantIds.isEmpty() ? Map.of()
                : stocks.findAvailabilityByVariantIds(variantIds).stream().collect(Collectors.toMap(
                        InventoryStockRepository.VariantAvailability::getVariantId,
                        availability -> availability.getAvailableQuantity() == null
                                ? 0 : availability.getAvailableQuantity().intValue()));

        List<PublicProductController.VariantDetails> variantDetails = activeVariants.stream()
                .map(variant -> PublicProductController.VariantDetails.from(variant,
                        availableByVariant.getOrDefault(variant.getId(), 0)))
                .toList();
        return PublicProductController.ProductDetails.from(product, variantDetails);
    }

    private PublicProductController.PageResponse<PublicProductController.ProductSummary> toPageResponse(
            Page<Product> result) {
        List<UUID> productIds = result.getContent().stream().map(Product::getId).toList();
        Map<UUID, List<ProductVariant>> variantsByProduct = productIds.isEmpty() ? Map.of()
                : variants.findByProduct_IdInAndStatus(productIds, "active").stream()
                    .collect(Collectors.groupingBy(variant -> variant.getProduct().getId()));
        Map<UUID, PublicProductController.SalesStats> statsByProduct = salesStats(productIds);
        List<PublicProductController.ProductSummary> content = result.getContent().stream()
                .map(product -> PublicProductController.ProductSummary.from(product,
                        variantsByProduct.getOrDefault(product.getId(), List.of()),
                        statsByProduct.getOrDefault(product.getId(), PublicProductController.SalesStats.NONE)))
                .toList();
        return new PublicProductController.PageResponse<>(content, result.getNumber(),
                result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    private Map<UUID, PublicProductController.SalesStats> salesStats(List<UUID> productIds) {
        if (productIds.isEmpty()) return Map.of();
        return products.findSalesStats(productIds).stream().collect(Collectors.toMap(
                ProductRepository.SalesStats::getProductId,
                row -> new PublicProductController.SalesStats(row.getSoldCount(),
                        row.getRatingAverage() == null ? null : Math.round(row.getRatingAverage() * 10) / 10.0,
                        row.getRatingCount())));
    }

    private String normalize(String value) {
        if (value == null || value.isBlank()) return "";
        return value.trim();
    }

    private void validatePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("page must be >= 0 and size must be between 1 and 100.");
        }
    }

    private Set<UUID> categoryTree(UUID rootId) {
        Set<UUID> result = new LinkedHashSet<>();
        Deque<UUID> pending = new ArrayDeque<>();
        result.add(rootId);
        pending.add(rootId);
        while (!pending.isEmpty()) {
            UUID parentId = pending.removeFirst();
            for (Category child : categories.findByParent_Id(parentId)) {
                UUID childId = child.getId();
                if (childId != null && result.add(childId)) pending.addLast(childId);
            }
        }
        return result;
    }
}
