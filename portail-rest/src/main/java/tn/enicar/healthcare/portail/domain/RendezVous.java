package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "rendez_vous")
public class RendezVous {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Patient patient;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Creneau creneau;

    @Column(nullable = false)
    private String motif;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Enums.TypeRendezVous type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Enums.StatutRendezVous statut;

    private String notes;

    private LocalDateTime dateCreation;
    private LocalDateTime dateModification;

    public RendezVous() {
    }

    public RendezVous(Patient patient, Creneau creneau, String motif, Enums.TypeRendezVous type,
                      Enums.StatutRendezVous statut, String notes) {
        this.patient = patient;
        this.creneau = creneau;
        this.motif = motif;
        this.type = type;
        this.statut = statut;
        this.notes = notes;
    }

    @PrePersist
    void onCreate() {
        dateCreation = LocalDateTime.now();
        dateModification = dateCreation;
    }

    @PreUpdate
    void onUpdate() {
        dateModification = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Patient getPatient() { return patient; }
    public Creneau getCreneau() { return creneau; }
    public void setCreneau(Creneau creneau) { this.creneau = creneau; }
    public String getMotif() { return motif; }
    public void setMotif(String motif) { this.motif = motif; }
    public Enums.TypeRendezVous getType() { return type; }
    public void setType(Enums.TypeRendezVous type) { this.type = type; }
    public Enums.StatutRendezVous getStatut() { return statut; }
    public void setStatut(Enums.StatutRendezVous statut) { this.statut = statut; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getDateCreation() { return dateCreation; }
    public LocalDateTime getDateModification() { return dateModification; }
}
