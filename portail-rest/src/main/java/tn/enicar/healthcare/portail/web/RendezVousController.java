package tn.enicar.healthcare.portail.web;

import tn.enicar.healthcare.portail.service.ForbiddenException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import tn.enicar.healthcare.portail.domain.Enums;
import tn.enicar.healthcare.portail.dto.Dtos.*;
import tn.enicar.healthcare.portail.service.RendezVousService;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api")
public class RendezVousController {

    private final RendezVousService service;
    private final AccessControl access;

    public RendezVousController(RendezVousService service, AccessControl access) {
        this.service = service;
        this.access = access;
    }

    /** Le rendez-vous doit appartenir a l'appelant (ou l'appelant est du personnel). */
    private void requireOwner(Long id) {
        if (!access.isStaff()) {
            access.requirePatient(service.consulter(id).patientId());
        }
    }

    // ------------------------------------------------------------------ Medecins

    @GetMapping("/medecins")
    @Tag(name = "Medecins & creneaux")
    @Operation(summary = "Lister les medecins, filtre optionnel par specialite")
    public List<MedecinDto> medecins(@RequestParam(required = false) String specialite) {
        return service.medecins(specialite);
    }

    @GetMapping("/medecins/{id}")
    @Tag(name = "Medecins & creneaux")
    @Operation(summary = "Consulter un medecin")
    public MedecinDto medecin(@PathVariable String id) {
        return service.medecin(id);
    }

    // ------------------------------------------------------------------ Creneaux

    @GetMapping("/creneaux")
    @Tag(name = "Medecins & creneaux")
    @Operation(summary = "Consulter les creneaux",
            description = "Par defaut : creneaux disponibles sur les 14 prochains jours (ou sur la journee 'date'). "
                    + "Passer disponible=false pour lister les creneaux deja reserves.")
    public List<CreneauDto> creneaux(@RequestParam(required = false) String medecinId,
                                     @RequestParam(required = false) String specialite,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                     @RequestParam(required = false, defaultValue = "true") Boolean disponible) {
        return service.creneaux(medecinId, specialite, date, disponible);
    }

    @GetMapping("/creneaux/{id}")
    @Tag(name = "Medecins & creneaux")
    @Operation(summary = "Consulter un creneau")
    public CreneauDto creneau(@PathVariable Long id) {
        return service.creneau(id);
    }

    // ------------------------------------------------------------------ Rendez-vous

    @GetMapping("/rendez-vous")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Lister les rendez-vous (filtres : patient, medecin, statut)")
    public List<RendezVousDto> lister(@RequestParam(required = false) String patientId,
                                      @RequestParam(required = false) String medecinId,
                                      @RequestParam(required = false) Enums.StatutRendezVous statut) {
        return service.lister(access.restrictToOwnPatient(patientId), medecinId, statut);
    }

    @GetMapping("/rendez-vous/{id}")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Consulter un rendez-vous")
    public RendezVousDto consulter(@PathVariable Long id) {
        RendezVousDto r = service.consulter(id);
        access.requirePatient(r.patientId());
        return r;
    }

    @PostMapping("/rendez-vous")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Prendre un rendez-vous sur un creneau disponible")
    public ResponseEntity<RendezVousDto> prendre(@Valid @RequestBody CreateRendezVousRequest req) {
        access.requirePatient(req.patientId());
        RendezVousDto created = service.prendre(req);
        var location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/rendez-vous/{id}")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Modifier un rendez-vous (creneau, motif, type, statut, notes)")
    public RendezVousDto modifier(@PathVariable Long id, @Valid @RequestBody UpdateRendezVousRequest req) {
        requireOwner(id);
        if (req.statut() != null && !access.isStaff()) {
            // un patient deplace ou annule (PATCH /annulation), il ne confirme ni ne cloture
            throw new ForbiddenException("Seul le personnel medical peut changer le statut d'un rendez-vous");
        }
        return service.modifier(id, req);
    }

    @PatchMapping("/rendez-vous/{id}/annulation")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Annuler un rendez-vous (le creneau redevient disponible)")
    public RendezVousDto annuler(@PathVariable Long id) {
        requireOwner(id);
        return service.annuler(id);
    }

    @DeleteMapping("/rendez-vous/{id}")
    @Tag(name = "Rendez-vous")
    @Operation(summary = "Supprimer un rendez-vous")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        access.requireStaff();
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}
