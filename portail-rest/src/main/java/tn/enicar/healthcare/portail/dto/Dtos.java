package tn.enicar.healthcare.portail.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import tn.enicar.healthcare.portail.domain.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.List;

/**
 * Objets de transfert (requetes / reponses) exposes par l'API REST.
 */
public final class Dtos {

    private Dtos() {
    }

    // ------------------------------------------------------------------ Patients

    @Schema(name = "Patient", description = "Profil patient")
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PatientDto(
            String id, String nom, String prenom, LocalDate dateNaissance, Integer age, Enums.Sexe sexe,
            String cin, String numeroVignetteCNAM, String groupeSanguin, String allergies,
            Coordonnees coordonnees, ContactUrgence contactUrgence) {

        public static PatientDto of(Patient p) {
            Integer age = p.getDateNaissance() == null ? null : Period.between(p.getDateNaissance(), LocalDate.now()).getYears();
            return new PatientDto(p.getId(), p.getNom(), p.getPrenom(), p.getDateNaissance(), age, p.getSexe(),
                    p.getCin(), p.getNumeroVignetteCNAM(), p.getGroupeSanguin(), p.getAllergies(),
                    new Coordonnees(p.getEmail(), p.getTelephone(), p.getAdresse(), p.getVille(), p.getCodePostal()),
                    new ContactUrgence(p.getContactUrgenceNom(), p.getContactUrgenceTelephone()));
        }
    }

    @Schema(description = "Coordonnees du patient")
    public record Coordonnees(
            @Email(message = "email invalide") String email,
            @Pattern(regexp = "^(\\+216)?[2-9]\\d{7}$", message = "telephone tunisien invalide (ex: +21698123456)") String telephone,
            @Size(max = 255) String adresse,
            @Size(max = 100) String ville,
            @Pattern(regexp = "^\\d{4}$", message = "code postal sur 4 chiffres") String codePostal) {
    }

    @Schema(description = "Personne a contacter en cas d'urgence")
    public record ContactUrgence(
            @Size(max = 150) String nom,
            @Pattern(regexp = "^(\\+216)?[2-9]\\d{7}$", message = "telephone tunisien invalide") String telephone) {
    }

    @Schema(description = "Creation d'un profil patient")
    public record CreatePatientRequest(
            @NotBlank @Pattern(regexp = "^P\\d{3,}$", message = "format attendu: P001") String id,
            @NotBlank String nom,
            @NotBlank String prenom,
            @NotNull @Past LocalDate dateNaissance,
            @NotNull Enums.Sexe sexe,
            @Pattern(regexp = "^\\d{8}$", message = "CIN sur 8 chiffres") String cin,
            @Pattern(regexp = "^CNAM-\\d{6}$", message = "format attendu: CNAM-123456") String numeroVignetteCNAM,
            String groupeSanguin,
            String allergies,
            @Valid Coordonnees coordonnees,
            @Valid ContactUrgence contactUrgence) {
    }

    @Schema(description = "Mise a jour complete du profil (hors identifiant)")
    public record UpdatePatientRequest(
            @NotBlank String nom,
            @NotBlank String prenom,
            @NotNull @Past LocalDate dateNaissance,
            @NotNull Enums.Sexe sexe,
            @Pattern(regexp = "^\\d{8}$", message = "CIN sur 8 chiffres") String cin,
            @Pattern(regexp = "^CNAM-\\d{6}$", message = "format attendu: CNAM-123456") String numeroVignetteCNAM,
            String groupeSanguin,
            String allergies,
            @Valid Coordonnees coordonnees,
            @Valid ContactUrgence contactUrgence) {
    }

    @Schema(description = "Mise a jour partielle des coordonnees : seuls les champs fournis sont modifies")
    public record UpdateCoordonneesRequest(
            @Valid Coordonnees coordonnees,
            @Valid ContactUrgence contactUrgence) {
    }

    // ------------------------------------------------------------------ Medecins / creneaux

    @Schema(name = "Medecin")
    public record MedecinDto(String id, String nom, String prenom, String specialite, String service, String telephone) {
        public static MedecinDto of(Medecin m) {
            return new MedecinDto(m.getId(), m.getNom(), m.getPrenom(), m.getSpecialite(), m.getService(), m.getTelephone());
        }
    }

    @Schema(name = "Creneau")
    public record CreneauDto(Long id, LocalDateTime debut, LocalDateTime fin, boolean disponible, boolean urgence,
                             MedecinDto medecin) {
        public static CreneauDto of(Creneau c) {
            return new CreneauDto(c.getId(), c.getDebut(), c.getFin(), c.isDisponible(), c.isUrgence(),
                    MedecinDto.of(c.getMedecin()));
        }
    }

    // ------------------------------------------------------------------ Rendez-vous

    @Schema(name = "RendezVous")
    public record RendezVousDto(Long id, String patientId, String patientNom, CreneauDto creneau, String motif,
                                Enums.TypeRendezVous type, Enums.StatutRendezVous statut, String notes,
                                LocalDateTime dateCreation, LocalDateTime dateModification) {
        public static RendezVousDto of(RendezVous r) {
            Patient p = r.getPatient();
            return new RendezVousDto(r.getId(), p.getId(), p.getPrenom() + " " + p.getNom(),
                    CreneauDto.of(r.getCreneau()), r.getMotif(), r.getType(), r.getStatut(), r.getNotes(),
                    r.getDateCreation(), r.getDateModification());
        }
    }

    @Schema(description = "Prise de rendez-vous sur un creneau disponible")
    public record CreateRendezVousRequest(
            @NotBlank String patientId,
            @NotNull Long creneauId,
            @NotBlank @Size(max = 255) String motif,
            Enums.TypeRendezVous type,
            @Size(max = 1000) String notes) {
    }

    @Schema(description = "Modification d'un rendez-vous : changement de creneau, motif, type ou notes")
    public record UpdateRendezVousRequest(
            Long creneauId,
            @Size(max = 255) String motif,
            Enums.TypeRendezVous type,
            Enums.StatutRendezVous statut,
            @Size(max = 1000) String notes) {
    }

    // ------------------------------------------------------------------ Ordonnances

    @Schema(name = "Ordonnance")
    public record OrdonnanceDto(String id, String patientId, MedecinDto medecin, LocalDate dateEmission,
                                LocalDate dateValidite, Enums.StatutOrdonnance statut, String remarques,
                                List<LigneDto> lignes) {
        public static OrdonnanceDto of(Ordonnance o) {
            return new OrdonnanceDto(o.getId(), o.getPatient().getId(), MedecinDto.of(o.getMedecin()),
                    o.getDateEmission(), o.getDateValidite(), o.getStatutEffectif(), o.getRemarques(),
                    o.getLignes().stream().map(l -> new LigneDto(l.getMedicament(), l.getDosage(),
                            l.getPosologie(), l.getDureeJours())).toList());
        }
    }

    @Schema(name = "LigneOrdonnance")
    public record LigneDto(String medicament, String dosage, String posologie, Integer dureeJours) {
    }

    // ------------------------------------------------------------------ Urgences

    @Schema(description = "Reservation automatique du premier creneau disponible pour une urgence")
    public record UrgenceRendezVousRequest(
            @NotBlank String patientId,
            @Schema(example = "Cardiologie") String specialite,
            @NotBlank @Size(max = 255) String motif,
            Enums.Priorite priorite,
            @Schema(description = "Identifiant de l'alerte d'origine (telemetrie gRPC)") String alerteId) {
    }

    @Schema(description = "Demande d'envoi d'une ambulance")
    public record AmbulanceRequest(
            @NotBlank String patientId,
            @Schema(description = "Adresse d'intervention ; par defaut l'adresse du patient") String adresse,
            @NotBlank @Size(max = 255) String motif,
            @NotNull Enums.Priorite priorite,
            String alerteId) {
    }

    @Schema(description = "Mise a jour du statut d'une intervention")
    public record StatutInterventionRequest(@NotNull Enums.StatutIntervention statut) {
    }

    @Schema(name = "InterventionAmbulance")
    public record InterventionDto(Long id, String patientId, String patientNom, String adresse, String motif,
                                  Enums.Priorite priorite, Enums.StatutIntervention statut, String vehicule,
                                  Integer delaiEstimeMinutes, String alerteOrigineId,
                                  LocalDateTime dateDemande, LocalDateTime dateMiseAJour) {
        public static InterventionDto of(InterventionAmbulance i) {
            Patient p = i.getPatient();
            return new InterventionDto(i.getId(), p.getId(), p.getPrenom() + " " + p.getNom(), i.getAdresse(),
                    i.getMotif(), i.getPriorite(), i.getStatut(), i.getVehicule(), i.getDelaiEstimeMinutes(),
                    i.getAlerteOrigineId(), i.getDateDemande(), i.getDateMiseAJour());
        }
    }
}
