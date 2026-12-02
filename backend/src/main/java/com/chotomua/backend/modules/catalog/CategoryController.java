package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.common.config.CacheConfig;
import com.chotomua.backend.modules.catalog.dto.CategoryRequest;
import com.chotomua.backend.modules.catalog.dto.CategoryResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/catalog/categories")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    @Cacheable(cacheNames = CacheConfig.CATEGORIES, key = "'all'")
    public List<CategoryResponse> list() {
        return categoryService.list().stream().map(CategoryResponse::from).toList();
    }

    @GetMapping("/{id}")
    @Cacheable(cacheNames = CacheConfig.CATEGORIES, key = "#id")
    public CategoryResponse get(@PathVariable UUID id) {
        return CategoryResponse.from(categoryService.get(id));
    }

    @CacheEvict(cacheNames = {CacheConfig.CATEGORIES, CacheConfig.PUBLIC_PRODUCTS}, allEntries = true)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse create(@Valid @RequestBody CategoryRequest request) {
        return CategoryResponse.from(categoryService.create(request));
    }

    @CacheEvict(cacheNames = {CacheConfig.CATEGORIES, CacheConfig.PUBLIC_PRODUCTS}, allEntries = true)
    @PutMapping("/{id}")
    public CategoryResponse update(@PathVariable UUID id, @Valid @RequestBody CategoryRequest request) {
        return CategoryResponse.from(categoryService.update(id, request));
    }

    @CacheEvict(cacheNames = {CacheConfig.CATEGORIES, CacheConfig.PUBLIC_PRODUCTS}, allEntries = true)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        categoryService.delete(id);
    }

}
