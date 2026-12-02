package com.chotomua.backend.modules.catalog;

import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import com.chotomua.backend.common.config.CacheConfig;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/catalog/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    public List<ProductResponse> list() {
        return productService.list().stream().map(ProductResponse::from).toList();
    }

    @GetMapping("/{id}")
    public ProductResponse get(@PathVariable UUID id) {
        return ProductResponse.from(productService.get(id));
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS}, allEntries = true)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProductResponse create(@Valid @RequestBody ProductRequest request) {
        return ProductResponse.from(productService.create(request));
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS}, allEntries = true)
    @PutMapping("/{id}")
    public ProductResponse update(@PathVariable UUID id, @Valid @RequestBody ProductRequest request) {
        return ProductResponse.from(productService.update(id, request));
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS}, allEntries = true)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @org.springframework.transaction.annotation.Transactional
    public void delete(@PathVariable UUID id) {
        productService.delete(id);
    }

    @CacheEvict(cacheNames = {CacheConfig.PUBLIC_PRODUCTS, CacheConfig.PUBLIC_PRODUCT, CacheConfig.TOP_SELLERS}, allEntries = true)
    @PostMapping("/{id}/images")
    @ResponseStatus(HttpStatus.CREATED)
    public ProductResponse uploadImages(@PathVariable UUID id, @RequestPart("files") List<MultipartFile> files)
            throws IOException {
        return ProductResponse.from(productService.uploadImages(id, files));
    }

    public record ProductRequest(
            @NotBlank @Size(max = 255) String name,
            UUID categoryId,
            @Size(max = 255) String brandName,
            String description,
            @jakarta.validation.constraints.Pattern(regexp = "draft|published") @Size(max = 20) String status,
            @jakarta.validation.constraints.Pattern(regexp = "game_disc|controller|accessory")
            @Size(max = 20) String productType,
            JsonNode platforms,
            @Size(max = 255) String publisher,
            @Size(max = 100) String genre,
            @Size(max = 10) String ageRating,
            LocalDate releaseDate,
            @jakarta.validation.constraints.Pattern(regexp = "wired|wireless|bluetooth")
            @Size(max = 20) String connectionType,
            @jakarta.validation.constraints.PositiveOrZero Integer warrantyMonths,
            @Size(max = 100) String originCountry,
            List<@Size(max = 500) String> imageUrls) {
    }

    public record ProductResponse(UUID id, UUID categoryId, String brandName, String name,
                                  String description, String status, String productType, JsonNode platforms,
                                  String publisher, String genre, String ageRating, LocalDate releaseDate,
                                  String connectionType, Integer warrantyMonths, String originCountry, JsonNode imageUrls) {
        static ProductResponse from(Product product) {
            return new ProductResponse(product.getId(),
                    product.getCategory() == null ? null : product.getCategory().getId(),
                    product.getBrandName(), product.getName(), product.getDescription(), product.getStatus(),
                    product.getProductType(), product.getPlatforms(), product.getPublisher(), product.getGenre(),
                    product.getAgeRating(), product.getReleaseDate(), product.getConnectionType(),
                    product.getWarrantyMonths(), product.getOriginCountry(), product.getImageUrls());
        }
    }
}
