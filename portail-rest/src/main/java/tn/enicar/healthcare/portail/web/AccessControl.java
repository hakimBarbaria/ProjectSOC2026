package tn.enicar.healthcare.portail.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;
import tn.enicar.healthcare.portail.service.ForbiddenException;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Autorisations a partir de l'identite transmise par l'API Gateway (en-tetes {@code X-Auth-*},
 * poses apres validation du JWT Keycloak et jamais repris du client).
 *
 * <ul>
 *   <li>MEDECIN / ADMIN : acces a tous les dossiers.</li>
 *   <li>PATIENT : uniquement son propre dossier (claim {@code patientId} du jeton).</li>
 *   <li>Sans en-tete {@code X-Auth-Roles} : appel interne (orchestrateur dans le reseau Docker,
 *       le service n'est pas expose directement) ; la passerelle pose toujours cet en-tete.</li>
 * </ul>
 */
@Component
public class AccessControl {

    public static final String ROLES = "X-Auth-Roles";
    public static final String PATIENT_ID = "X-Auth-Patient-Id";

    private final HttpServletRequest request;

    public AccessControl(HttpServletRequest request) {
        this.request = request;
    }

    record Caller(boolean internal, Set<String> roles, String patientId) {
        boolean staff() {
            return internal || roles.contains("MEDECIN") || roles.contains("ADMIN");
        }
    }

    Caller caller() {
        String roles = request.getHeader(ROLES);
        if (roles == null) {
            return new Caller(true, Set.of(), null);
        }
        Set<String> set = Arrays.stream(roles.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
        String pid = request.getHeader(PATIENT_ID);
        return new Caller(false, set, pid == null || pid.isBlank() ? null : pid.trim().toUpperCase());
    }

    public boolean isStaff() {
        return caller().staff();
    }

    /** Reserve au personnel medical (ou a un appel interne). */
    public void requireStaff() {
        if (!isStaff()) {
            throw new ForbiddenException("Action reservee au personnel medical");
        }
    }

    /** Personnel medical, ou le patient titulaire du dossier {@code patientId}. */
    public void requirePatient(String patientId) {
        Caller c = caller();
        if (c.staff()) {
            return;
        }
        if (c.patientId() == null || patientId == null || !c.patientId().equalsIgnoreCase(patientId)) {
            throw new ForbiddenException("Acces refuse : ce dossier ne vous appartient pas");
        }
    }

    /**
     * Filtre patient d'une liste : le personnel voit ce qu'il demande, un patient ne voit que
     * son propre dossier (demander celui d'un autre est refuse).
     */
    public String restrictToOwnPatient(String requested) {
        Caller c = caller();
        if (c.staff()) {
            return requested;
        }
        if (c.patientId() == null) {
            throw new ForbiddenException("Aucun dossier patient n'est associe a ce compte");
        }
        if (requested != null && !requested.equalsIgnoreCase(c.patientId())) {
            throw new ForbiddenException("Acces refuse : ce dossier ne vous appartient pas");
        }
        return c.patientId();
    }
}
