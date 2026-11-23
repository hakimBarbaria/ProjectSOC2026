package tn.enicar.healthcare.portail.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ApiConfig implements WebMvcConfigurer {

    @Value("${portail.cors.allowed-origins:*}")
    private String[] allowedOrigins;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns(allowedOrigins)
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .exposedHeaders("Location");
    }

    @Bean
    public OpenAPI portailOpenApi() {
        return new OpenAPI().info(new Info()
                .title("Smart Healthcare - Portail Patient & Rendez-vous (REST)")
                .version("1.0.0")
                .description("Service 2 : gestion des rendez-vous (CRUD), consultation des creneaux disponibles, "
                        + "historique des prescriptions, mise a jour du profil patient, et flux d'urgence "
                        + "(creneau d'urgence / envoi d'ambulance) utilises par l'orchestrateur.")
                .contact(new Contact().name("ENICarthage - GINF 3")));
    }
}
