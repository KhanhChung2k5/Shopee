package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.catalog.dto.CreateGoodsReceiptRequest;
import com.chotomua.backend.modules.catalog.dto.GoodsReceiptResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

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

}
