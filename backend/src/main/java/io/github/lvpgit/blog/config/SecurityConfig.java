package io.github.lvpgit.blog.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {
    @Bean
    UserDetailsService author(@Value("${blog.admin-name}") String name,
                              @Value("${blog.admin-password}") String password) {
        if (password.isBlank()) throw new IllegalStateException("请在 .env 配置 BLOG_ADMIN_PASSWORD");
        var user = User.withUsername(name)
                .password("{bcrypt}" + new BCryptPasswordEncoder().encode(password)).roles("AUTHOR").build();
        return new InMemoryUserDetailsManager(user);
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/session", "/api/articles", "/api/articles/*",
                                "/api/portfolio", "/api/media/*").permitAll()
                        .requestMatchers("/api/admin/**").authenticated()
                        .anyRequest().denyAll())
                .formLogin(login -> login.loginProcessingUrl("/api/login")
                        .successHandler((req, res, auth) -> res.setStatus(204))
                        .failureHandler((req, res, error) -> res.setStatus(401)))
                .logout(logout -> logout.logoutUrl("/api/logout")
                        .logoutSuccessHandler((req, res, auth) -> res.setStatus(204)))
                .exceptionHandling(errors -> errors.authenticationEntryPoint((req, res, error) -> res.setStatus(401)))
                .requestCache(cache -> cache.disable())
                .build();
    }
}
