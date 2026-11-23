package tn.enicar.healthcare.portail.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * Profil patient. L'identifiant (P001, P002...) est partage avec les services
 * SOAP (dossier CNAM), GraphQL (tableau de bord) et gRPC (telemetrie).
 */
@Entity
@Table(name = "patient")
public class Patient {

    @Id
    @Column(length = 16)
    private String id;

    @Column(nullable = false)
    private String nom;

    @Column(nullable = false)
    private String prenom;

    private LocalDate dateNaissance;

    @Enumerated(EnumType.STRING)
    private Enums.Sexe sexe;

    @Column(unique = true, length = 8)
    private String cin;

    /** Code de la vignette CNAM (verifie par le service SOAP). */
    private String numeroVignetteCNAM;

    private String groupeSanguin;
    private String allergies;

    // Coordonnees
    private String email;
    private String telephone;
    private String adresse;
    private String ville;
    private String codePostal;

    // Personne a contacter en cas d'urgence
    private String contactUrgenceNom;
    private String contactUrgenceTelephone;

    public Patient() {
    }

    public Patient(String id, String nom, String prenom, LocalDate dateNaissance, Enums.Sexe sexe, String cin,
                   String numeroVignetteCNAM, String groupeSanguin, String allergies, String email,
                   String telephone, String adresse, String ville, String codePostal,
                   String contactUrgenceNom, String contactUrgenceTelephone) {
        this.id = id;
        this.nom = nom;
        this.prenom = prenom;
        this.dateNaissance = dateNaissance;
        this.sexe = sexe;
        this.cin = cin;
        this.numeroVignetteCNAM = numeroVignetteCNAM;
        this.groupeSanguin = groupeSanguin;
        this.allergies = allergies;
        this.email = email;
        this.telephone = telephone;
        this.adresse = adresse;
        this.ville = ville;
        this.codePostal = codePostal;
        this.contactUrgenceNom = contactUrgenceNom;
        this.contactUrgenceTelephone = contactUrgenceTelephone;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getNom() { return nom; }
    public void setNom(String nom) { this.nom = nom; }
    public String getPrenom() { return prenom; }
    public void setPrenom(String prenom) { this.prenom = prenom; }
    public LocalDate getDateNaissance() { return dateNaissance; }
    public void setDateNaissance(LocalDate dateNaissance) { this.dateNaissance = dateNaissance; }
    public Enums.Sexe getSexe() { return sexe; }
    public void setSexe(Enums.Sexe sexe) { this.sexe = sexe; }
    public String getCin() { return cin; }
    public void setCin(String cin) { this.cin = cin; }
    public String getNumeroVignetteCNAM() { return numeroVignetteCNAM; }
    public void setNumeroVignetteCNAM(String numeroVignetteCNAM) { this.numeroVignetteCNAM = numeroVignetteCNAM; }
    public String getGroupeSanguin() { return groupeSanguin; }
    public void setGroupeSanguin(String groupeSanguin) { this.groupeSanguin = groupeSanguin; }
    public String getAllergies() { return allergies; }
    public void setAllergies(String allergies) { this.allergies = allergies; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getTelephone() { return telephone; }
    public void setTelephone(String telephone) { this.telephone = telephone; }
    public String getAdresse() { return adresse; }
    public void setAdresse(String adresse) { this.adresse = adresse; }
    public String getVille() { return ville; }
    public void setVille(String ville) { this.ville = ville; }
    public String getCodePostal() { return codePostal; }
    public void setCodePostal(String codePostal) { this.codePostal = codePostal; }
    public String getContactUrgenceNom() { return contactUrgenceNom; }
    public void setContactUrgenceNom(String contactUrgenceNom) { this.contactUrgenceNom = contactUrgenceNom; }
    public String getContactUrgenceTelephone() { return contactUrgenceTelephone; }
    public void setContactUrgenceTelephone(String contactUrgenceTelephone) { this.contactUrgenceTelephone = contactUrgenceTelephone; }
}
