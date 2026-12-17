package cockpitng;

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
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;

@Configuration
class SecurityConfig {

  /** Tout est fermé par défaut : sans connexion, le serveur répond 401. */
  @Bean
  SecurityFilterChain security(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(r -> r
            .requestMatchers(HttpMethod.POST, "/api/signup").permitAll()
            // Page d'erreur de Spring : sans elle, un refus (400, 409) à l'inscription deviendrait « non connecté »
            .requestMatchers("/error").permitAll()
            .anyRequest().authenticated())
        // Jeton anti-CSRF : un autre site ne peut pas agir avec la session de l'utilisateur
        .csrf(c -> c.spa())
        .formLogin(f -> f
            .loginProcessingUrl("/api/login")
            .successHandler((request, response, auth) -> response.setStatus(204))
            .failureHandler((request, response, error) -> response.setStatus(401)))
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
