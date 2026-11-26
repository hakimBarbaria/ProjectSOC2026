package tn.enicar.healthcare.portail.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.enicar.healthcare.portail.domain.*;
import tn.enicar.healthcare.portail.domain.Enums.Priorite;
import tn.enicar.healthcare.portail.domain.Enums.StatutIntervention;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.repository.CreneauRepository;
import tn.enicar.healthcare.portail.repository.InterventionAmbulanceRepository;
import tn.enicar.healthcare.portail.repository.MedecinRepository;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Flux d'urgence appeles par l'orchestrateur lors d'une alerte de telemetrie :
 * reservation automatique d'un creneau d'urgence ou envoi d'une ambulance.
 */
@Service
@Transactional
public class UrgenceService {

    /** Flotte d'ambulances simulee. */
    static final List<String> FLOTTE = List.of("AMB-TUN-01", "AMB-TUN-02", "AMB-TUN-03", "AMB-ARI-01", "AMB-BEN-01");

    private static final Set<StatutIntervention> ACTIVES =
            EnumSet.of(StatutIntervention.DEPECHEE, StatutIntervention.EN_ROUTE,
                    StatutIntervention.SUR_PLACE, StatutIntervention.TRANSPORT_HOPITAL);

    private final CreneauRepository creneaux;
    private final MedecinRepository medecins;
    private final InterventionAmbulanceRepository interventions;
    private final PatientService patientService;
    private final RendezVousService rendezVousService;

    public UrgenceService(CreneauRepository creneaux, MedecinRepository medecins,
                          InterventionAmbulanceRepository interventions, PatientService patientService,
                          RendezVousService rendezVousService) {
        this.creneaux = creneaux;
        this.medecins = medecins;
        this.interventions = interventions;
        this.patientService = patientService;
        this.rendezVousService = rendezVousService;
    }

    /**
     * Reserve le premier creneau libre pour la specialite demandee, dans un delai qui depend
     * de la priorite (CRITIQUE : 2h, HAUTE : 6h, sinon 24h). Si aucun n'est libre dans ce delai,
     * un creneau d'urgence est ouvert dans 30 minutes chez un medecin de la specialite.
     */
    public RendezVousDto reserverCreneauUrgence(UrgenceRendezVousRequest req) {
        Patient patient = patientService.get(req.patientId());
        String specialite = blankToNull(req.specialite());
        Priorite priorite = req.priorite() == null ? Priorite.HAUTE : req.priorite();
        LocalDateTime now = LocalDateTime.now();

        Creneau creneau = creneaux.search(null, specialite, true, now, now.plusHours(delaiMaxHeures(priorite))).stream()
                .findFirst()
                .orElseGet(() -> ouvrirCreneauUrgence(specialite, now));

        String notes = "Urgence priorite " + priorite + (req.alerteId() == null ? "" : " - alerte " + req.alerteId());
        RendezVous rdv = rendezVousService.prendre(patient, creneau, req.motif(), Enums.TypeRendezVous.URGENCE,
                Enums.StatutRendezVous.CONFIRME, notes);
        return RendezVousDto.of(rdv);
    }

    public InterventionDto envoyerAmbulance(AmbulanceRequest req) {
        Patient patient = patientService.get(req.patientId());
        String adresse = blankToNull(req.adresse());
        if (adresse == null) {
            adresse = patient.getAdresse() == null ? null
                    : patient.getAdresse() + (patient.getVille() == null ? "" : ", " + patient.getVille());
        }
        if (adresse == null) {
            throw new ConflictException("Aucune adresse d'intervention connue pour le patient " + patient.getId());
        }

        Set<String> occupees = interventions.findByStatutIn(ACTIVES).stream()
                .map(InterventionAmbulance::getVehicule).collect(Collectors.toSet());
        String vehicule = FLOTTE.stream().filter(v -> !occupees.contains(v)).findFirst()
                .orElseThrow(() -> new ConflictException("Aucune ambulance disponible pour le moment"));

        InterventionAmbulance i = new InterventionAmbulance(patient, adresse, req.motif(), req.priorite(),
                vehicule, delaiEstime(req.priorite()), blankToNull(req.alerteId()));
        return InterventionDto.of(interventions.save(i));
    }

    @Transactional(readOnly = true)
    public List<InterventionDto> interventions(String patientId) {
        List<InterventionAmbulance> list = patientId == null
                ? interventions.findAllByOrderByDateDemandeDesc()
                : interventions.findByPatientIdOrderByDateDemandeDesc(patientId);
        return list.stream().map(InterventionDto::of).toList();
    }

    @Transactional(readOnly = true)
    public InterventionDto intervention(Long id) {
        return InterventionDto.of(getIntervention(id));
    }

    public InterventionDto changerStatut(Long id, StatutIntervention statut) {
        InterventionAmbulance i = getIntervention(id);
        if (!ACTIVES.contains(i.getStatut())) {
            throw new ConflictException("L'intervention " + id + " est deja cloturee (" + i.getStatut() + ")");
        }
        // The intervention only moves forward (DEPECHEE -> EN_ROUTE -> SUR_PLACE -> TRANSPORT_HOPITAL -> TERMINEE),
        // or is cancelled. Going back would e.g. re-dispatch a vehicle that is already on site.
        if (statut != StatutIntervention.ANNULEE && statut.ordinal() <= i.getStatut().ordinal()) {
            throw new ConflictException("Transition de statut invalide : " + i.getStatut() + " -> " + statut);
        }
        i.setStatut(statut);
        return InterventionDto.of(i);
    }

    // ------------------------------------------------------------------ helpers

    private Creneau ouvrirCreneauUrgence(String specialite, LocalDateTime now) {
        List<Medecin> candidats = specialite == null ? medecins.findAll() : medecins.findBySpecialiteIgnoreCase(specialite);
        if (candidats.isEmpty()) {
            throw new NotFoundException("Specialite", specialite);
        }
        LocalDateTime debut = now.plusMinutes(30).truncatedTo(ChronoUnit.MINUTES);
        return creneaux.save(new Creneau(candidats.get(0), debut, debut.plusMinutes(30), true));
    }

    static int delaiMaxHeures(Priorite p) {
        return switch (p) {
            case CRITIQUE -> 2;
            case HAUTE -> 6;
            default -> 24;
        };
    }

    static int delaiEstime(Priorite p) {
        return switch (p) {
            case CRITIQUE -> 8;
            case HAUTE -> 15;
            case MOYENNE -> 30;
            case BASSE -> 60;
        };
    }

    private InterventionAmbulance getIntervention(Long id) {
        return interventions.findById(id).orElseThrow(() -> new NotFoundException("Intervention", id));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }
}
