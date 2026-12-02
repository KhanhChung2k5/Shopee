package com.chotomua.backend.modules.catalog;

import org.springframework.cache.annotation.Cacheable;
import com.chotomua.backend.common.config.CacheConfig;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Public product discovery endpoints; internal CRUD remains under /api/catalog/products. */
@RestController
@RequestMapping("/api/products")
public class PublicProductController {

    private final PublicProductService publicProductService;

    public PublicProductController(PublicProductService publicProductService) {
        this.publicProductService = publicProductService;
    }

    /** Public homepage "best sellers" ranking — total quantity sold across
     * non-cancelled orders. Reads order_items directly (snapshot-safe even
     * if a variant is later deactivated). */
    @GetMapping("/top-sellers")
    @Cacheable(cacheNames = CacheConfig.TOP_SELLERS, key = "T(java.lang.Math).max(1, T(java.lang.Math).min(#limit, 20))")
    public List<TopSellerResponse> topSellers(@RequestParam(defaultValue = "5") int limit) {
        return publicProductService.topSellers(limit);
    }

    public record TopSellerResponse(UUID productId, String name, BigDecimal price, long soldQuantity,
                                    String imageUrl) {
    }

    @GetMapping
    @Cacheable(cacheNames = CacheConfig.PUBLIC_PRODUCTS,
            key = "#categoryId + '|' + #brandName + '|' + #productType + '|' + #search + '|' + #page + '|' + #size")
    public PageResponse<ProductSummary> list(
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) String brandName,
            @RequestParam(required = false) String productType,
            @RequestParam(name = "search", required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return publicProductService.list(categoryId, brandName, productType, search, page, size);
    }

    /**
     * Products a voucher applies to: those of any listed type OR with any listed id. Both empty = every
     * published product. Not cached: the combinations are open-ended.
     */
    @GetMapping("/scope")
    public PageResponse<ProductSummary> inScope(
            @RequestParam(name = "types", required = false) List<String> types,
            @RequestParam(name = "ids", required = false) List<UUID> ids,
            @RequestParam(name = "search", required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return publicProductService.inScope(types, ids, search, page, size);
    }

    @GetMapping("/{id}")
    @Cacheable(cacheNames = CacheConfig.PUBLIC_PRODUCT, key = "#id")
    public ProductDetails get(@PathVariable UUID id) {
        return publicProductService.get(id);
    }

    public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {
    }

    record SalesStats(long soldCount, Double ratingAverage, long ratingCount) {
        static final SalesStats NONE = new SalesStats(0, null, 0);
    }

    public record ProductSummary(UUID id, UUID categoryId, String name, String brandName,
                                 String productType, JsonNode platforms, JsonNode imageUrls,
                                 BigDecimal price, BigDecimal comparePrice,
                                 long soldCount, Double ratingAverage, long ratingCount) {
        static ProductSummary from(Product product, List<ProductVariant> variants, SalesStats stats) {
            ProductVariant lowest = variants.stream()
                    .min(java.util.Comparator.comparing(ProductVariant::getPrice)).orElse(null);
            return new ProductSummary(product.getId(),
                    product.getCategory() == null ? null : product.getCategory().getId(), product.getName(),
                    product.getBrandName(), product.getProductType(), product.getPlatforms(),
                    displayImages(product, lowest),
                    lowest == null ? null : lowest.getPrice(), lowest == null ? null : lowest.getComparePrice(),
                    stats.soldCount(), stats.ratingAverage(), stats.ratingCount());
        }

        private static JsonNode displayImages(Product product, ProductVariant lowest) {
            JsonNode productImages = product.getImageUrls();
            if (productImages != null && productImages.isArray() && productImages.size() > 0) {
                return productImages;
            }
            if (lowest != null && lowest.getImageUrl() != null && !lowest.getImageUrl().isBlank()) {
                return JsonNodeFactory.instance.arrayNode().add(lowest.getImageUrl());
            }
            return productImages;
        }
    }

    public record ProductDetails(UUID id, UUID categoryId, String name, String brandName, String description,
                                 String productType, JsonNode platforms, String publisher, String genre,
                                 String ageRating, LocalDate releaseDate, String connectionType,
                                 Integer warrantyMonths, String originCountry, JsonNode imageUrls, List<VariantDetails> variants) {
        static ProductDetails from(Product product, List<VariantDetails> variants) {
            return new ProductDetails(product.getId(),
                    product.getCategory() == null ? null : product.getCategory().getId(), product.getName(),
                    product.getBrandName(), product.getDescription(), product.getProductType(),
                    product.getPlatforms(), product.getPublisher(), product.getGenre(), product.getAgeRating(),
                    product.getReleaseDate(), product.getConnectionType(), product.getWarrantyMonths(),
                    product.getOriginCountry(), product.getImageUrls(), variants);
        }
    }

    public record VariantDetails(UUID id, String sku, JsonNode attributes, BigDecimal price,
                                 BigDecimal comparePrice, String imageUrl, int availableQuantity) {
        static VariantDetails from(ProductVariant variant, int availableQuantity) {
            return new VariantDetails(variant.getId(), variant.getSku(), variant.getAttributes(),
                    variant.getPrice(), variant.getComparePrice(), variant.getImageUrl(), availableQuantity);
        }
    }
}
