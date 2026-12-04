package com.chotomua.backend.modules.catalog.dto;

import com.chotomua.backend.modules.catalog.Category;
import java.util.UUID;

public record CategoryResponse(UUID id, String name, String slug, UUID parentId) {
    public static CategoryResponse from(Category category) {
        return new CategoryResponse(category.getId(), category.getName(), category.getSlug(),
                category.getParent() == null ? null : category.getParent().getId());
    }
}
