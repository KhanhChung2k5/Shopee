package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.modules.catalog.dto.ProductResponse;
import com.chotomua.backend.modules.catalog.dto.ProductRequest;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;

@Service
@Transactional
public class ProductService {
    private final ProductRepository products;
    private final CategoryRepository categories;
    private final ProductImageStorage imageStorage;

    public ProductService(ProductRepository products, CategoryRepository categories, ProductImageStorage imageStorage) {
        this.products = products; this.categories = categories; this.imageStorage = imageStorage;
    }
    @Transactional(readOnly = true) public List<ProductResponse> list() { return products.findAll().stream().map(ProductResponse::from).toList(); }
    @Transactional(readOnly = true) public ProductResponse get(UUID id) { return ProductResponse.from(find(id)); }
    public ProductResponse create(ProductRequest request) { Product product = new Product(request.name().trim()); apply(product, request); return ProductResponse.from(products.save(product)); }
    public ProductResponse update(UUID id, ProductRequest request) { Product product = find(id); product.setName(request.name().trim()); apply(product, request); return ProductResponse.from(products.save(product)); }
    public void delete(UUID id) {
        try { products.delete(find(id)); products.flush(); }
        catch (DataIntegrityViolationException exception) { throw new IllegalStateException("Sản phẩm đã có trong đơn hàng, phiếu nhập, khuyến mãi hoặc giỏ hàng nên không xoá được. Hãy chuyển trạng thái sang Bản nháp để ẩn khỏi cửa hàng."); }
    }
    public ProductResponse uploadImages(UUID id, List<MultipartFile> files) throws IOException {
        Product product = find(id);
        if (files.isEmpty()) throw new IllegalArgumentException("Cần chọn ít nhất một ảnh.");
        ArrayNode urls = product.getImageUrls() instanceof ArrayNode existing ? existing.deepCopy() : JsonNodeFactory.instance.arrayNode();
        for (MultipartFile file : files) urls.add(imageStorage.store(file));
        product.setImageUrls(urls);
        return ProductResponse.from(products.save(product));
    }
    private Product find(UUID id) { return products.findById(id).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy sản phẩm: " + id)); }
    private void apply(Product product, ProductRequest request) {
        product.setCategory(request.categoryId() == null ? null : categories.findById(request.categoryId()).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy danh mục: " + request.categoryId())));
        product.setBrandName(request.brandName()); product.setDescription(request.description()); product.setStatus(request.status() == null ? "draft" : request.status());
        product.setProductType(request.productType() == null ? "accessory" : request.productType()); product.setPlatforms(request.platforms()); product.setPublisher(request.publisher()); product.setGenre(request.genre());
        product.setAgeRating(request.ageRating()); product.setReleaseDate(request.releaseDate()); product.setConnectionType(request.connectionType()); product.setWarrantyMonths(request.warrantyMonths()); product.setOriginCountry(request.originCountry());
        if (request.imageUrls() != null) { ArrayNode urls = JsonNodeFactory.instance.arrayNode(); request.imageUrls().forEach(urls::add); product.setImageUrls(urls); }
    }
}
