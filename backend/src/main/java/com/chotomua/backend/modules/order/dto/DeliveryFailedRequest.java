package com.chotomua.backend.modules.order.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Why a shipment could not be delivered. */
public record DeliveryFailedRequest(@NotBlank @Size(max = 500) String reason) {
}
