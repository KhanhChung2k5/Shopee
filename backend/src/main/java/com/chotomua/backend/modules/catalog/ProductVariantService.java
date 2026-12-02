package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.modules.catalog.dto.ProductVariantRequest;
import com.chotomua.backend.modules.catalog.dto.ProductVariantResponse;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProductVariantService {

    private final ProductVariantRepository variants;
    private final ProductRepository products;

    public ProductVariantService(ProductVariantRepository variants, ProductRepository products) {
        this.variants = variants;
        this.products = products;
    }

    @Transactional(readOnly = true)
    public List<ProductVariantResponse> list() {
        return variants.findAllByOrderBySkuAsc().stream().map(ProductVariantResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public ProductVariantResponse get(UUID id) {
        return ProductVariantResponse.from(find(id));
    }

    public ProductVariantResponse create(ProductVariantRequest request) {
        Product product = product(request.productId());
        String sku = normalizeSku(request.sku());
        if (variants.existsBySkuIgnoreCase(sku)) {
            throw new IllegalArgumentException("Mã SKU " + sku + " đã được dùng cho sản phẩm khác.");
        }
        ProductVariant variant = new ProductVariant(product, sku, request.price());
        apply(variant, request);
        return ProductVariantResponse.from(variants.save(variant));
    }

    public ProductVariantResponse update(UUID id, ProductVariantRequest request) {
        ProductVariant variant = find(id);
        String sku = normalizeSku(request.sku());
        if (variants.existsBySkuIgnoreCaseAndIdNot(sku, id)) {
            throw new IllegalArgumentException("Mã SKU " + sku + " đã được dùng cho sản phẩm khác.");
        }
        variant.setProduct(product(request.productId()));
        variant.setSku(sku);
        variant.setPrice(request.price());
        apply(variant, request);
        return ProductVariantResponse.from(variants.save(variant));
    }

    public void delete(UUID id) {
        variants.delete(find(id));
    }

    private Product product(UUID id) {
        return products.findById(id).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy sản phẩm: " + id));
    }

    private ProductVariant find(UUID id) {
        return variants.findById(id).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy biến thể sản phẩm: " + id));
    }

    private static String normalizeSku(String value) {
        return value.trim().toUpperCase(Locale.ROOT);
    }

    private static void apply(ProductVariant variant, ProductVariantRequest request) {
        variant.setAttributes(request.attributes());
        variant.setComparePrice(request.comparePrice());
        variant.setImageUrl(request.imageUrl());
        variant.setStatus(request.status() == null ? "active" : request.status());
    }
}
