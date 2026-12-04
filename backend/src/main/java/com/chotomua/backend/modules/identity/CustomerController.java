package com.chotomua.backend.modules.identity;

import com.chotomua.backend.modules.identity.dto.CustomerDetailResponse;
import com.chotomua.backend.modules.identity.dto.CustomerResponse;
import com.chotomua.backend.modules.identity.dto.CustomerStatusUpdateRequest;
import com.chotomua.backend.modules.identity.dto.TemporaryPasswordResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** CS/admin read/status-management view over buyer accounts (CRM "Khách hàng" page). */
@RestController
@RequestMapping("/customers")
public class CustomerController {

    private final CustomerService customerService;

    public CustomerController(CustomerService customerService) {
        this.customerService = customerService;
    }

    /** Temporary password for a customer who cannot log in (DEPT_CS only, see SecurityConfig). */
    @PostMapping("/{id}/temporary-password")
    public TemporaryPasswordResponse issueTemporaryPassword(@PathVariable UUID id) {
        return customerService.issueTemporaryPassword(id);
    }

    /** One customer with addresses and every order (status, payment, total) — CS / admin, like the rest of /customers. */
    @GetMapping("/{id}/detail")
    public CustomerDetailResponse detail(@PathVariable UUID id) {
        return customerService.detail(id);
    }

    @GetMapping
    public List<CustomerResponse> list() {
        return customerService.list();
    }

    @PatchMapping("/{id}/status")
    public CustomerResponse updateStatus(@PathVariable UUID id, @Valid @RequestBody CustomerStatusUpdateRequest request) {
        return customerService.updateStatus(id, request);
    }
}
