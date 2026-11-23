package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Demande d'envoi d'ambulance (SAMU / transport medicalise) au domicile d'un patient.
 */
@Entity
@Table(name = "intervention_ambulance")
public class InterventionAmbulance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Patient patient;

    @Column(nullable = false)
    private String adresse;

    @Column(nullable = false)
    private String motif;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Enums.Priorite priorite;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Enums.StatutIntervention statut;

    private String vehicule;
    private Integer delaiEstimeMinutes;

    /** Identifiant de l'alerte d'origine (ex. alerte gRPC de telemetrie). */
    private String alerteOrigineId;

    private LocalDateTime dateDemande;
    private LocalDateTime dateMiseAJour;

    public InterventionAmbulance() {
    }

    public InterventionAmbulance(Patient patient, String adresse, String motif, Enums.Priorite priorite,
                                 String vehicule, Integer delaiEstimeMinutes, String alerteOrigineId) {
        this.patient = patient;
        this.adresse = adresse;
        this.motif = motif;
        this.priorite = priorite;
        this.vehicule = vehicule;
        this.delaiEstimeMinutes = delaiEstimeMinutes;
        this.alerteOrigineId = alerteOrigineId;
        this.statut = Enums.StatutIntervention.DEPECHEE;
    }

    @PrePersist
    void onCreate() {
        dateDemande = LocalDateTime.now();
        dateMiseAJour = dateDemande;
    }

    @PreUpdate
    void onUpdate() {
        dateMiseAJour = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Patient getPatient() { return patient; }
    public String getAdresse() { return adresse; }
    public String getMotif() { return motif; }
    public Enums.Priorite getPriorite() { return priorite; }
    public Enums.StatutIntervention getStatut() { return statut; }
    public void setStatut(Enums.StatutIntervention statut) { this.statut = statut; }
    public String getVehicule() { return vehicule; }
    public Integer getDelaiEstimeMinutes() { return delaiEstimeMinutes; }
    public String getAlerteOrigineId() { return alerteOrigineId; }
    public LocalDateTime getDateDemande() { return dateDemande; }
    public LocalDateTime getDateMiseAJour() { return dateMiseAJour; }
}
