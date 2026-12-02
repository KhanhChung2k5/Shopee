package com.chotomua.backend.modules.identity;

import com.chotomua.backend.modules.identity.dto.ChangePasswordRequest;
import com.chotomua.backend.modules.identity.dto.UserProfileResponse;
import com.chotomua.backend.modules.identity.dto.UserProfileUpdateRequest;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The signed-in user's own account: profile and password. */
@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    /** Change your own password: the current one must be given, so a borrowed session alone cannot do it. */
    @Transactional
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        User user = find(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Mật khẩu hiện tại không đúng");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new IllegalArgumentException("Mật khẩu mới phải khác mật khẩu hiện tại");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
    }

    @Transactional(readOnly = true)
    public UserProfileResponse profile(UUID userId) {
        return UserProfileResponse.from(find(userId));
    }

    @Transactional
    public UserProfileResponse updateProfile(UUID userId, UserProfileUpdateRequest request) {
        User user = find(userId);
        user.setFullName(request.fullName());
        user.setAvatarUrl(request.avatarUrl());
        user.setGender(request.gender());
        user.setDob(request.dob());
        return UserProfileResponse.from(user);
    }

    private User find(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("Không tìm thấy user"));
    }
}
