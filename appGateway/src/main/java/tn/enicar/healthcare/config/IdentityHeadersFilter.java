package tn.enicar.healthcare.config;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.stream.Collectors;

/**
 * Passes the verified caller identity to the downstream services as trusted headers.
 *
 * <p>Any {@code X-Auth-*} header sent by the client is removed first, so a caller cannot
 * impersonate another user or role. The headers are always present on routed requests
 * (empty values for anonymous calls): a downstream service only treats a request without
 * {@code X-Auth-Roles} as an internal call (e.g. the orchestrator inside the Docker network).
 */
@Component
public class IdentityHeadersFilter implements GlobalFilter, Ordered {

    public static final String ROLES = "X-Auth-Roles";
    public static final String PATIENT_ID = "X-Auth-Patient-Id";
    public static final String USER = "X-Auth-User";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        return ReactiveSecurityContextHolder.getContext()
                .map(SecurityContext::getAuthentication)
                .filter(JwtAuthenticationToken.class::isInstance)
                .cast(JwtAuthenticationToken.class)
                .map(auth -> withIdentity(exchange,
                        auth.getAuthorities().stream()
                                .map(GrantedAuthority::getAuthority)
                                .filter(a -> a.startsWith("ROLE_"))
                                .map(a -> a.substring(5))
                                .collect(Collectors.joining(",")),
                        auth.getToken().getClaimAsString("patientId"),
                        auth.getToken().getClaimAsString("preferred_username")))
                .defaultIfEmpty(withIdentity(exchange, "", null, null))
                .flatMap(chain::filter);
    }

    private static ServerWebExchange withIdentity(ServerWebExchange exchange, String roles, String patientId, String user) {
        return exchange.mutate().request(r -> r.headers(h -> {
            h.remove(ROLES);
            h.remove(PATIENT_ID);
            h.remove(USER);
            h.set(ROLES, roles);
            setIfPresent(h, PATIENT_ID, patientId);
            setIfPresent(h, USER, user);
        })).build();
    }

    private static void setIfPresent(HttpHeaders h, String name, String value) {
        if (value != null && !value.isBlank()) {
            h.set(name, value);
        }
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
