package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "medecin")
public class Medecin {

    @Id
    @Column(length = 16)
    private String id;

    @Column(nullable = false)
    private String nom;

    @Column(nullable = false)
    private String prenom;

    @Column(nullable = false)
    private String specialite;

    /** Service hospitalier (Cardiologie, Pneumologie...). */
    private String service;

    private String telephone;

    public Medecin() {
    }

    public Medecin(String id, String nom, String prenom, String specialite, String service, String telephone) {
        this.id = id;
        this.nom = nom;
        this.prenom = prenom;
        this.specialite = specialite;
        this.service = service;
        this.telephone = telephone;
    }

    public String getId() { return id; }
    public String getNom() { return nom; }
    public String getPrenom() { return prenom; }
    public String getSpecialite() { return specialite; }
    public String getService() { return service; }
    public String getTelephone() { return telephone; }
}
