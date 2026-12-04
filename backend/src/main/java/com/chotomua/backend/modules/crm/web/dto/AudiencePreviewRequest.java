package com.chotomua.backend.modules.crm.web.dto;

import com.chotomua.backend.modules.crm.port.dto.ProductFilter;
import java.util.List;
import java.util.UUID;

/** Thân yêu cầu ước tính người mua. */
public record AudiencePreviewRequest(List<UUID> productIds, ProductFilter filter) {
}
