package com.chotomua.backend.modules.catalog;

import com.chotomua.backend.modules.catalog.dto.CategoryResponse;
import com.chotomua.backend.modules.catalog.dto.CategoryRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Application service for category rules; HTTP handling stays in CategoryController. */
@Service
@Transactional
public class CategoryService {
    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) { this.categories = categories; }

    @Transactional(readOnly = true)
    public List<CategoryResponse> list() { return categories.findAll().stream().map(CategoryResponse::from).toList(); }

    @Transactional(readOnly = true)
    public CategoryResponse get(UUID id) { return CategoryResponse.from(find(id)); }

    public CategoryResponse create(CategoryRequest request) {
        String slug = request.slug().trim();
        if (categories.existsBySlug(slug)) throw new DuplicateKeyException("Đường dẫn (slug) danh mục đã tồn tại.");
        Category category = new Category(request.name().trim(), slug);
        category.setParent(parent(request.parentId()));
        return CategoryResponse.from(categories.save(category));
    }

    public CategoryResponse update(UUID id, CategoryRequest request) {
        Category category = find(id);
        String slug = request.slug().trim();
        if (categories.existsBySlugAndIdNot(slug, id)) throw new DuplicateKeyException("Đường dẫn (slug) danh mục đã tồn tại.");
        Category candidateParent = parent(request.parentId());
        rejectCycle(category, candidateParent);
        category.setName(request.name().trim());
        category.setSlug(slug);
        category.setParent(candidateParent);
        return CategoryResponse.from(categories.save(category));
    }

    public void delete(UUID id) { categories.delete(find(id)); }

    private Category find(UUID id) { return categories.findById(id).orElseThrow(() -> new CatalogNotFoundException("Không tìm thấy danh mục: " + id)); }
    private Category parent(UUID id) { return id == null ? null : find(id); }
    private void rejectCycle(Category category, Category parent) {
        for (Category current = parent; current != null; current = current.getParent()) {
            if (category.getId().equals(current.getId())) throw new IllegalArgumentException("Danh mục cha không được tạo vòng lặp.");
        }
    }
}
