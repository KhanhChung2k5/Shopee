package com.chotomua.backend.modules.identity;

import com.chotomua.backend.modules.crm.application.CrmOrderEvents;
import com.chotomua.backend.modules.crm.port.OrderPort;
import com.chotomua.backend.modules.identity.dto.CustomerDetailResponse;
import com.chotomua.backend.modules.identity.dto.CustomerResponse;
import com.chotomua.backend.modules.identity.dto.CustomerStatusUpdateRequest;
import com.chotomua.backend.modules.identity.dto.TemporaryPasswordResponse;
import com.chotomua.backend.modules.order.OrderService;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** CS/admin management of buyer accounts (CRM "Khách hàng" page). */
@Service
public class CustomerService {

    private final UserRepository userRepository;
    // Unfinished orders / refunds of a buyer (shared with the CRM customer service)
    private final OrderPort orders;
    // Hashes the temporary password CS hands to a customer
    private final PasswordEncoder passwordEncoder;

    // Optional so slim test contexts still start
    private CrmOrderEvents crmEvents;
    private OrderService orderService;
    private AddressRepository addresses;

    public CustomerService(UserRepository userRepository, OrderPort orders, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.orders = orders;
        this.passwordEncoder = passwordEncoder;
    }

    @Autowired(required = false)
    void setCrmEvents(CrmOrderEvents crmEvents) {
        this.crmEvents = crmEvents;
    }

    @Autowired(required = false)
    void setOrderService(OrderService orderService) {
        this.orderService = orderService;
    }

    @Autowired(required = false)
    void setAddresses(AddressRepository addresses) {
        this.addresses = addresses;
    }

    /**
     * A customer who cannot log in gets a temporary password from CS (DEPT_CS only, see SecurityConfig): an account
     * CS just created has no usable password yet, and one who forgot theirs has no email or SMS reset to fall back on.
     * It replaces the old password, is returned this one time only, and the customer changes it on the profile page.
     */
    @Transactional
    public TemporaryPasswordResponse issueTemporaryPassword(UUID id) {
        User user = findBuyer(id);
        if (!"active".equals(user.getStatus())) {
            throw new IllegalStateException("Chỉ cấp mật khẩu tạm cho tài khoản đang hoạt động.");
        }
        String password = TemporaryPasswords.generate();
        user.setPasswordHash(passwordEncoder.encode(password));
        return new TemporaryPasswordResponse(password);
    }

    /** One customer with addresses and every order (status, payment, total). */
    @Transactional(readOnly = true)
    public CustomerDetailResponse detail(UUID id) {
        User user = findBuyer(id);
        return CustomerDetailResponse.of(user,
                addresses == null ? List.of() : addresses.findByUserId(id),
                orderService == null ? List.of() : orderService.listForCustomer(id));
    }

    @Transactional(readOnly = true)
    public List<CustomerResponse> list() {
        return userRepository.findByRoleOrderByCreatedAtDesc("buyer").stream()
                .map(CustomerResponse::from)
                .toList();
    }

    @Transactional
    public CustomerResponse updateStatus(UUID id, CustomerStatusUpdateRequest request) {
        User user = findBuyer(id);
        // A soft-deleted account only comes back through POST /api/customers/{id}/restore (CSKH only, audited)
        if ("deleted".equals(user.getStatus()) && !"deleted".equals(request.status())) {
            throw new IllegalStateException("Khách hàng đã bị xoá. Dùng chức năng Khôi phục để mở lại tài khoản.");
        }
        // Locking or deleting a buyer mid-order would strand the delivery or the money still owed to them
        if (("locked".equals(request.status()) || "deleted".equals(request.status())) && !request.status().equals(user.getStatus())) {
            OrderPort.OpenWork open = orders.openWork(id);
            if (open.any()) {
                throw new IllegalStateException("Không thể " + ("locked".equals(request.status()) ? "khóa" : "xóa")
                        + " khách đang có " + open.describe() + ". Hãy xử lý xong trước.");
            }
        }
        boolean changed = !request.status().equals(user.getStatus());
        user.setStatus(request.status());
        if (changed && crmEvents != null) crmEvents.onCustomerStatusChanged(id);
        return CustomerResponse.from(user);
    }

    private User findBuyer(UUID id) {
        return userRepository.findById(id)
                .filter(u -> "buyer".equals(u.getRole()))
                .orElseThrow(() -> new NoSuchElementException("Không tìm thấy khách hàng"));
    }
}
