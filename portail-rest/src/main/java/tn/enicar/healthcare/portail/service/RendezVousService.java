package tn.enicar.healthcare.portail.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.enicar.healthcare.portail.domain.*;
import tn.enicar.healthcare.portail.domain.Enums.StatutRendezVous;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.repository.CreneauRepository;
import tn.enicar.healthcare.portail.repository.MedecinRepository;
import tn.enicar.healthcare.portail.repository.RendezVousRepository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class RendezVousService {

    private final RendezVousRepository rendezVous;
    private final CreneauRepository creneaux;
    private final MedecinRepository medecins;
    private final PatientService patientService;

    public RendezVousService(RendezVousRepository rendezVous, CreneauRepository creneaux,
                             MedecinRepository medecins, PatientService patientService) {
        this.rendezVous = rendezVous;
        this.creneaux = creneaux;
        this.medecins = medecins;
        this.patientService = patientService;
    }

    // ------------------------------------------------------------------ Medecins / creneaux

    @Transactional(readOnly = true)
    public List<MedecinDto> medecins(String specialite) {
        List<Medecin> list = specialite == null ? medecins.findAll() : medecins.findBySpecialiteIgnoreCase(specialite);
        return list.stream().map(MedecinDto::of).toList();
    }

    @Transactional(readOnly = true)
    public MedecinDto medecin(String id) {
        return MedecinDto.of(medecins.findById(id).orElseThrow(() -> new NotFoundException("Medecin", id)));
    }

    /**
     * Recherche de creneaux. Par defaut : creneaux disponibles a partir de maintenant, sur 14 jours.
     * Si {@code date} est fournie, la recherche est limitee a cette journee.
     */
    @Transactional(readOnly = true)
    public List<CreneauDto> creneaux(String medecinId, String specialite, LocalDate date, Boolean disponible) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime from = date == null ? now : date.atStartOfDay();
        LocalDateTime to = date == null ? now.plusDays(14) : date.plusDays(1).atStartOfDay();
        if (from.isBefore(now) && Boolean.TRUE.equals(disponible)) {
            from = now; // un creneau passe n'est jamais reservable
        }
        return creneaux.search(medecinId, specialite, disponible, from, to).stream().map(CreneauDto::of).toList();
    }

    @Transactional(readOnly = true)
    public CreneauDto creneau(Long id) {
        return CreneauDto.of(getCreneau(id));
    }

    // ------------------------------------------------------------------ Rendez-vous CRUD

    @Transactional(readOnly = true)
    public List<RendezVousDto> lister(String patientId, String medecinId, StatutRendezVous statut) {
        return rendezVous.search(patientId, medecinId, statut).stream().map(RendezVousDto::of).toList();
    }

    @Transactional(readOnly = true)
    public RendezVousDto consulter(Long id) {
        return RendezVousDto.of(get(id));
    }

    public RendezVousDto prendre(CreateRendezVousRequest req) {
        Patient patient = patientService.get(req.patientId());
        Creneau creneau = reserver(req.creneauId());
        Enums.TypeRendezVous type = req.type() == null ? Enums.TypeRendezVous.CONSULTATION : req.type();
        RendezVous rdv = new RendezVous(patient, creneau, req.motif(), type, StatutRendezVous.PLANIFIE, req.notes());
        return RendezVousDto.of(rendezVous.save(rdv));
    }

    /** Reservation d'un creneau deja choisi, utilisee aussi par le flux d'urgence. */
    RendezVous prendre(Patient patient, Creneau creneau, String motif, Enums.TypeRendezVous type,
                       StatutRendezVous statut, String notes) {
        if (!creneau.isDisponible()) {
            throw new ConflictException("Le creneau " + creneau.getId() + " n'est plus disponible");
        }
        creneau.setDisponible(false);
        return rendezVous.save(new RendezVous(patient, creneau, motif, type, statut, notes));
    }

    public RendezVousDto modifier(Long id, UpdateRendezVousRequest req) {
        RendezVous rdv = get(id);
        verifierModifiable(rdv);

        if (req.creneauId() != null && !req.creneauId().equals(rdv.getCreneau().getId())) {
            Creneau nouveau = reserver(req.creneauId());
            rdv.getCreneau().setDisponible(true);
            rdv.setCreneau(nouveau);
        }
        if (req.motif() != null && !req.motif().isBlank()) rdv.setMotif(req.motif());
        if (req.type() != null) rdv.setType(req.type());
        if (req.notes() != null) rdv.setNotes(req.notes());
        if (req.statut() != null) changerStatut(rdv, req.statut());
        return RendezVousDto.of(rdv);
    }

    public RendezVousDto annuler(Long id) {
        RendezVous rdv = get(id);
        verifierModifiable(rdv);
        changerStatut(rdv, StatutRendezVous.ANNULE);
        return RendezVousDto.of(rdv);
    }

    public void supprimer(Long id) {
        RendezVous rdv = get(id);
        if (rdv.getStatut() != StatutRendezVous.ANNULE && rdv.getStatut() != StatutRendezVous.TERMINE) {
            rdv.getCreneau().setDisponible(true);
        }
        rendezVous.delete(rdv);
    }

    // ------------------------------------------------------------------ helpers

    private void changerStatut(RendezVous rdv, StatutRendezVous statut) {
        if (statut == StatutRendezVous.ANNULE) {
            rdv.getCreneau().setDisponible(true);
        }
        rdv.setStatut(statut);
    }

    private void verifierModifiable(RendezVous rdv) {
        if (rdv.getStatut() == StatutRendezVous.ANNULE || rdv.getStatut() == StatutRendezVous.TERMINE) {
            throw new ConflictException("Le rendez-vous " + rdv.getId() + " est " + rdv.getStatut()
                    + " et ne peut plus etre modifie");
        }
    }

    private Creneau reserver(Long creneauId) {
        Creneau c = getCreneau(creneauId);
        if (!c.isDisponible()) {
            throw new ConflictException("Le creneau " + creneauId + " n'est plus disponible");
        }
        if (c.getDebut().isBefore(LocalDateTime.now())) {
            throw new ConflictException("Le creneau " + creneauId + " est deja passe");
        }
        c.setDisponible(false);
        return c;
    }

    private Creneau getCreneau(Long id) {
        return creneaux.findById(id).orElseThrow(() -> new NotFoundException("Creneau", id));
    }

    private RendezVous get(Long id) {
        return rendezVous.findById(id).orElseThrow(() -> new NotFoundException("Rendez-vous", id));
    }
}
