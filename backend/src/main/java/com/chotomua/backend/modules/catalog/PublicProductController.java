package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.catalog.dto.PageResponse;
import com.chotomua.backend.modules.catalog.dto.ProductDetails;
import com.chotomua.backend.modules.catalog.dto.ProductSummary;
import com.chotomua.backend.modules.catalog.dto.TopSellerResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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

}
