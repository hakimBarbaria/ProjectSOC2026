package tn.enicar.healthcare.portail.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.service.UrgenceService;

import java.util.List;

@RestController
@RequestMapping("/api/urgences")
@Tag(name = "Urgences", description = "Creneaux d'urgence et envoi d'ambulance (appeles par l'orchestrateur)")
public class UrgenceController {

    private final UrgenceService service;
    private final AccessControl access;

    public UrgenceController(UrgenceService service, AccessControl access) {
        this.service = service;
        this.access = access;
    }

    @PostMapping("/rendez-vous")
    @Operation(summary = "Reserver automatiquement le premier creneau d'urgence disponible")
    public ResponseEntity<RendezVousDto> reserver(@Valid @RequestBody UrgenceRendezVousRequest req) {
        access.requireStaff();
        RendezVousDto rdv = service.reserverCreneauUrgence(req);
        var location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/rendez-vous/{id}").buildAndExpand(rdv.id()).toUri();
        return ResponseEntity.created(location).body(rdv);
    }

    @PostMapping("/ambulances")
    @Operation(summary = "Declencher l'envoi d'une ambulance au domicile du patient")
    public ResponseEntity<InterventionDto> envoyer(@Valid @RequestBody AmbulanceRequest req) {
        access.requireStaff();
        InterventionDto i = service.envoyerAmbulance(req);
        var location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(i.id()).toUri();
        return ResponseEntity.created(location).body(i);
    }

    @GetMapping("/ambulances")
    @Operation(summary = "Lister les interventions d'ambulance")
    public List<InterventionDto> lister(@RequestParam(required = false) String patientId) {
        access.requireStaff();
        return service.interventions(patientId);
    }

    @GetMapping("/ambulances/{id}")
    @Operation(summary = "Suivre une intervention")
    public InterventionDto consulter(@PathVariable Long id) {
        access.requireStaff();
        return service.intervention(id);
    }

    @PatchMapping("/ambulances/{id}/statut")
    @Operation(summary = "Mettre a jour le statut d'une intervention")
    public InterventionDto changerStatut(@PathVariable Long id, @Valid @RequestBody StatutInterventionRequest req) {
        access.requireStaff();
        return service.changerStatut(id, req.statut());
    }
}
