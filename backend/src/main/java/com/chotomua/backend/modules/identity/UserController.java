package com.chotomua.backend.modules.identity;

import com.chotomua.backend.modules.identity.dto.ChangePasswordRequest;
import com.chotomua.backend.modules.identity.dto.UserProfileResponse;
import com.chotomua.backend.modules.identity.dto.UserProfileUpdateRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** "/me" always resolves to the caller's own account — the id comes from the JWT, never a path param. */
@RestController
@RequestMapping("/users/me")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(Authentication authentication, @Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(currentUserId(authentication), request);
    }

    @GetMapping
    public UserProfileResponse me(Authentication authentication) {
        return userService.profile(currentUserId(authentication));
    }

    @PatchMapping
    public UserProfileResponse update(Authentication authentication, @Valid @RequestBody UserProfileUpdateRequest request) {
        return userService.updateProfile(currentUserId(authentication), request);
    }

    private static UUID currentUserId(Authentication authentication) {
        return UUID.fromString((String) authentication.getPrincipal());
    }
}
