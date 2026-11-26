package tn.enicar.healthcare.portail.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import tn.enicar.healthcare.portail.domain.Enums;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.service.OrdonnanceService;
import tn.enicar.healthcare.portail.service.PatientService;
import tn.enicar.healthcare.portail.service.RendezVousService;
import tn.enicar.healthcare.portail.service.UrgenceService;

import java.util.List;

@RestController
@RequestMapping("/api/patients")
@Tag(name = "Patients", description = "Profil patient, coordonnees et historique")
public class PatientController {

    private final PatientService patients;
    private final RendezVousService rendezVous;
    private final OrdonnanceService ordonnances;
    private final UrgenceService urgences;
    private final AccessControl access;

    public PatientController(PatientService patients, RendezVousService rendezVous,
                             OrdonnanceService ordonnances, UrgenceService urgences, AccessControl access) {
        this.patients = patients;
        this.rendezVous = rendezVous;
        this.ordonnances = ordonnances;
        this.urgences = urgences;
        this.access = access;
    }

    @GetMapping
    @Operation(summary = "Lister les patients")
    public List<PatientDto> lister() {
        access.requireStaff();
        return patients.lister();
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter le profil d'un patient")
    public PatientDto consulter(@PathVariable String id) {
        access.requirePatient(id);
        return patients.consulter(id);
    }

    @PostMapping
    @Operation(summary = "Creer un profil patient")
    public ResponseEntity<PatientDto> creer(@Valid @RequestBody CreatePatientRequest req) {
        access.requireStaff();
        PatientDto created = patients.creer(req);
        var location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre a jour l'ensemble du profil patient")
    public PatientDto mettreAJour(@PathVariable String id, @Valid @RequestBody UpdatePatientRequest req) {
        access.requireStaff(); // identite, CIN, CNAM : modifiables par le personnel uniquement
        return patients.mettreAJour(id, req);
    }

    @PatchMapping("/{id}/coordonnees")
    @Operation(summary = "Mettre a jour partiellement les coordonnees et le contact d'urgence")
    public PatientDto mettreAJourCoordonnees(@PathVariable String id, @Valid @RequestBody UpdateCoordonneesRequest req) {
        access.requirePatient(id);
        return patients.mettreAJourCoordonnees(id, req);
    }

    @GetMapping("/{id}/rendez-vous")
    @Operation(summary = "Rendez-vous d'un patient")
    public List<RendezVousDto> rendezVous(@PathVariable String id,
                                          @RequestParam(required = false) Enums.StatutRendezVous statut) {
        access.requirePatient(id);
        patients.consulter(id);
        return rendezVous.lister(id, null, statut);
    }

    @GetMapping("/{id}/prescriptions")
    @Operation(summary = "Historique des prescriptions et ordonnances d'un patient")
    public List<OrdonnanceDto> prescriptions(@PathVariable String id,
                                             @RequestParam(required = false) Enums.StatutOrdonnance statut) {
        access.requirePatient(id);
        return ordonnances.historique(id, statut);
    }

    @GetMapping("/{id}/interventions")
    @Operation(summary = "Interventions d'ambulance d'un patient")
    public List<InterventionDto> interventions(@PathVariable String id) {
        access.requirePatient(id);
        patients.consulter(id);
        return urgences.interventions(id);
    }
}
