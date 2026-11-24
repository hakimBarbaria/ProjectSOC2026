package tn.enicar.healthcare.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import reactor.core.publisher.Mono;

import java.util.Collection;
import java.util.List;
import java.util.Map;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain securityFilterChain(ServerHttpSecurity http) {
        return http
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .authorizeExchange(ex -> ex
                        // CORS preflight carries no token (answered by the gateway's globalcors)
                        .pathMatchers(HttpMethod.OPTIONS).permitAll()

                        // Public: gateway info/health, API docs, WSDL
                        .pathMatchers("/", "/actuator/health", "/actuator/info").permitAll()
                        .pathMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                        .pathMatchers(HttpMethod.GET, "/ws/*.wsdl").permitAll()
                        .pathMatchers("/actuator/**").hasRole("ADMIN")

                        // Medical staff only
                        .pathMatchers("/ws", "/ws/**").hasAnyRole("MEDECIN", "ADMIN")
                        .pathMatchers("/graphql").hasAnyRole("MEDECIN", "ADMIN")
                        .pathMatchers("/api/telemetrie/**").hasAnyRole("MEDECIN", "ADMIN")
                        .pathMatchers("/api/interventions/**").hasAnyRole("MEDECIN", "ADMIN")
                        .pathMatchers("/api/urgences/**").hasAnyRole("MEDECIN", "ADMIN")

                        // Patient portal REST (any logged-in user)
                        .pathMatchers("/api/**").authenticated()

                        .anyExchange().denyAll())
                .oauth2ResourceServer(oauth2 ->
                        oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtConverter())))
                .build();
    }

    /** Keycloak puts roles in realm_access.roles; Spring expects ROLE_xxx authorities. */
    private Converter<Jwt, Mono<AbstractAuthenticationToken>> jwtConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Object realmAccess = jwt.getClaims().get("realm_access");
            if (realmAccess instanceof Map<?, ?> map && map.get("roles") instanceof Collection<?> roles) {
                return roles.stream()
                        .map(r -> (GrantedAuthority) new SimpleGrantedAuthority("ROLE_" + r))
                        .toList();
            }
            return List.<GrantedAuthority>of();
        });
        return new ReactiveJwtAuthenticationConverterAdapter(converter);
    }
}