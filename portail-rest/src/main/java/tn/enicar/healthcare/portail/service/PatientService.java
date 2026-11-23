package tn.enicar.healthcare.portail.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.enicar.healthcare.portail.domain.Patient;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.repository.PatientRepository;

import java.util.List;

@Service
@Transactional
public class PatientService {

    private final PatientRepository patients;

    public PatientService(PatientRepository patients) {
        this.patients = patients;
    }

    @Transactional(readOnly = true)
    public List<PatientDto> lister() {
        return patients.findAll().stream().map(PatientDto::of).toList();
    }

    @Transactional(readOnly = true)
    public PatientDto consulter(String id) {
        return PatientDto.of(get(id));
    }

    public PatientDto creer(CreatePatientRequest req) {
        if (patients.existsById(req.id())) {
            throw new ConflictException("Un patient avec l'identifiant " + req.id() + " existe deja");
        }
        if (req.cin() != null && patients.existsByCin(req.cin())) {
            throw new ConflictException("Un patient avec le CIN " + req.cin() + " existe deja");
        }
        Patient p = new Patient();
        p.setId(req.id());
        appliquerProfil(p, req.nom(), req.prenom(), req.dateNaissance(), req.sexe(), req.cin(),
                req.numeroVignetteCNAM(), req.groupeSanguin(), req.allergies());
        appliquerCoordonnees(p, req.coordonnees(), req.contactUrgence(), false);
        return PatientDto.of(patients.save(p));
    }

    /** PUT : remplace l'ensemble du profil. */
    public PatientDto mettreAJour(String id, UpdatePatientRequest req) {
        Patient p = get(id);
        if (req.cin() != null && patients.existsByCinAndIdNot(req.cin(), id)) {
            throw new ConflictException("Le CIN " + req.cin() + " est deja attribue a un autre patient");
        }
        appliquerProfil(p, req.nom(), req.prenom(), req.dateNaissance(), req.sexe(), req.cin(),
                req.numeroVignetteCNAM(), req.groupeSanguin(), req.allergies());
        appliquerCoordonnees(p, req.coordonnees(), req.contactUrgence(), false);
        return PatientDto.of(p);
    }

    /** PATCH : ne modifie que les coordonnees fournies (champs non nuls). */
    public PatientDto mettreAJourCoordonnees(String id, UpdateCoordonneesRequest req) {
        Patient p = get(id);
        appliquerCoordonnees(p, req.coordonnees(), req.contactUrgence(), true);
        return PatientDto.of(p);
    }

    Patient get(String id) {
        return patients.findById(id).orElseThrow(() -> new NotFoundException("Patient", id));
    }

    private static void appliquerProfil(Patient p, String nom, String prenom, java.time.LocalDate naissance,
                                        tn.enicar.healthcare.portail.domain.Enums.Sexe sexe, String cin,
                                        String vignette, String groupeSanguin, String allergies) {
        p.setNom(nom);
        p.setPrenom(prenom);
        p.setDateNaissance(naissance);
        p.setSexe(sexe);
        p.setCin(cin);
        p.setNumeroVignetteCNAM(vignette);
        p.setGroupeSanguin(groupeSanguin);
        p.setAllergies(allergies);
    }

    private static void appliquerCoordonnees(Patient p, Coordonnees c, ContactUrgence u, boolean partiel) {
        if (c != null) {
            if (!partiel || c.email() != null) p.setEmail(c.email());
            if (!partiel || c.telephone() != null) p.setTelephone(c.telephone());
            if (!partiel || c.adresse() != null) p.setAdresse(c.adresse());
            if (!partiel || c.ville() != null) p.setVille(c.ville());
            if (!partiel || c.codePostal() != null) p.setCodePostal(c.codePostal());
        } else if (!partiel) {
            p.setEmail(null);
            p.setTelephone(null);
            p.setAdresse(null);
            p.setVille(null);
            p.setCodePostal(null);
        }
        if (u != null) {
            if (!partiel || u.nom() != null) p.setContactUrgenceNom(u.nom());
            if (!partiel || u.telephone() != null) p.setContactUrgenceTelephone(u.telephone());
        } else if (!partiel) {
            p.setContactUrgenceNom(null);
            p.setContactUrgenceTelephone(null);
        }
    }
}
