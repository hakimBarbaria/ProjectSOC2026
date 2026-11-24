package tn.enicar.healthcare;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class RootController {

    @GetMapping("/")
    public Map<String, Object> root() {
        return Map.of(
                "service", "api-gateway",
                "routes", Map.of(
                        "SOAP", "/ws (WSDL: /ws/patients.wsdl)",
                        "REST", "/api/patients, /api/medecins, /api/creneaux, /api/rendez-vous, /api/urgences (docs: /swagger-ui.html)",
                        "GraphQL", "/graphql",
                        "Telemetrie (gRPC gateway + SSE)", "/api/telemetrie/ (SSE: /api/telemetrie/flux)",
                        "Orchestrateur", "/api/interventions",
                        "Health", "/actuator/health",
                        "Routes", "/actuator/gateway/routes"));
    }
}