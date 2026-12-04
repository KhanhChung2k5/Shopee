package com.chotomua.backend.modules.catalog.dto;

public record SalesStats(long soldCount, Double ratingAverage, long ratingCount) {
    public static final SalesStats NONE = new SalesStats(0, null, 0);
}
