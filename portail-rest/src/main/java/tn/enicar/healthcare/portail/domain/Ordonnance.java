package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Ordonnance (prescription) emise par un medecin pour un patient.
 */
@Entity
@Table(name = "ordonnance")
public class Ordonnance {

    @Id
    @Column(length = 32)
    private String id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Patient patient;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Medecin medecin;

    @Column(nullable = false)
    private LocalDate dateEmission;

    private LocalDate dateValidite;

    @Enumerated(EnumType.STRING)
    private Enums.StatutOrdonnance statut;

    private String remarques;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "ligne_ordonnance", joinColumns = @JoinColumn(name = "ordonnance_id"))
    @OrderColumn(name = "position")
    private List<LigneOrdonnance> lignes = new ArrayList<>();

    public Ordonnance() {
    }

    public Ordonnance(String id, Patient patient, Medecin medecin, LocalDate dateEmission, LocalDate dateValidite,
                      Enums.StatutOrdonnance statut, String remarques, List<LigneOrdonnance> lignes) {
        this.id = id;
        this.patient = patient;
        this.medecin = medecin;
        this.dateEmission = dateEmission;
        this.dateValidite = dateValidite;
        this.statut = statut;
        this.remarques = remarques;
        this.lignes = new ArrayList<>(lignes);
    }

    /** Statut effectif : une ordonnance active dont la date de validite est depassee est expiree. */
    public Enums.StatutOrdonnance getStatutEffectif() {
        if (statut == Enums.StatutOrdonnance.ACTIVE && dateValidite != null && dateValidite.isBefore(LocalDate.now())) {
            return Enums.StatutOrdonnance.EXPIREE;
        }
        return statut;
    }

    public String getId() { return id; }
    public Patient getPatient() { return patient; }
    public Medecin getMedecin() { return medecin; }
    public LocalDate getDateEmission() { return dateEmission; }
    public LocalDate getDateValidite() { return dateValidite; }
    public Enums.StatutOrdonnance getStatut() { return statut; }
    public String getRemarques() { return remarques; }
    public List<LigneOrdonnance> getLignes() { return lignes; }

    @Embeddable
    public static class LigneOrdonnance {
        private String medicament;
        private String dosage;
        private String posologie;
        private Integer dureeJours;

        public LigneOrdonnance() {
        }

        public LigneOrdonnance(String medicament, String dosage, String posologie, Integer dureeJours) {
            this.medicament = medicament;
            this.dosage = dosage;
            this.posologie = posologie;
            this.dureeJours = dureeJours;
        }

        public String getMedicament() { return medicament; }
        public String getDosage() { return dosage; }
        public String getPosologie() { return posologie; }
        public Integer getDureeJours() { return dureeJours; }
    }
}
