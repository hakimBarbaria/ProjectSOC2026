package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Creneau horaire d'un medecin. Un creneau reserve n'est plus disponible.
 * Le champ {@code version} protege contre la double reservation concurrente.
 */
@Entity
@Table(name = "creneau", indexes = @Index(columnList = "debut"))
public class Creneau {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    private Medecin medecin;

    @Column(nullable = false)
    private LocalDateTime debut;

    @Column(nullable = false)
    private LocalDateTime fin;

    private boolean disponible = true;

    /** Creneau ouvert specialement pour une urgence. */
    private boolean urgence = false;

    @Version
    private Long version;

    public Creneau() {
    }

    public Creneau(Medecin medecin, LocalDateTime debut, LocalDateTime fin, boolean urgence) {
        this.medecin = medecin;
        this.debut = debut;
        this.fin = fin;
        this.urgence = urgence;
    }

    public Long getId() { return id; }
    public Medecin getMedecin() { return medecin; }
    public LocalDateTime getDebut() { return debut; }
    public LocalDateTime getFin() { return fin; }
    public boolean isDisponible() { return disponible; }
    public void setDisponible(boolean disponible) { this.disponible = disponible; }
    public boolean isUrgence() { return urgence; }
}
