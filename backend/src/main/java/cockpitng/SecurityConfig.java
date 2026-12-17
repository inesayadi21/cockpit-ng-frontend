package cockpitng;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class SecurityConfig {

  /** Tout est fermé par défaut : sans connexion, le serveur répond 401. */
  @Bean
  SecurityFilterChain security(HttpSecurity http, Throttle throttle) throws Exception {
    return http
        .authorizeHttpRequests(r -> r
            .requestMatchers(HttpMethod.POST, "/api/signup").permitAll()
            // Page d'erreur de Spring : sans elle, un refus (400, 409) à l'inscription deviendrait « non connecté »
            .requestMatchers("/error").permitAll()
            .anyRequest().authenticated())
        // Jeton anti-CSRF : un autre site ne peut pas agir avec la session de l'utilisateur
        .csrf(c -> c.spa())
        // Le serveur ne renvoie que des données : interdit tout script, style ou cadre si une réponse était ouverte comme une page
        .headers(h -> h.contentSecurityPolicy(p -> p.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
        .formLogin(f -> f
            .loginProcessingUrl("/api/login")
            .successHandler((request, response, auth) -> {
              throttle.loginSucceeded(request.getParameter("username"));
              response.setStatus(204);
            })
            .failureHandler((request, response, error) -> {
              throttle.loginFailed(request.getParameter("username"));
              response.setStatus(401);
            }))
        // Identifiant bloqué après trop d'échecs : on refuse avant même de regarder le mot de passe
        .addFilterBefore(new OncePerRequestFilter() {
          @Override
          protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
              throws ServletException, IOException {
            long wait = "POST".equals(request.getMethod()) && (request.getContextPath() + "/api/login").equals(request.getRequestURI())
                ? throttle.loginWait(request.getParameter("username")) : 0;
            if (wait == 0) {
              chain.doFilter(request, response);
              return;
            }
            response.setHeader("Retry-After", String.valueOf(wait));
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
          }
        }, UsernamePasswordAuthenticationFilter.class)
        .logout(l -> l
            .logoutUrl("/api/logout")
            .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
        .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
        .build();
  }

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  UserDetailsService accounts(Users users) {
    return id -> users.passwordHash(id)
        .map(hash -> User.withUsername(id).password(hash).authorities("USER").build())
        .orElseThrow(() -> new UsernameNotFoundException(id));
  }
}
