package tn.enicar.healthcare.portail.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;
import tn.enicar.healthcare.portail.dto.Dtos.OrdonnanceDto;
import tn.enicar.healthcare.portail.service.OrdonnanceService;

@RestController
@RequestMapping("/api/ordonnances")
@Tag(name = "Ordonnances", description = "Prescriptions medicales")
public class OrdonnanceController {

    private final OrdonnanceService service;
    private final AccessControl access;

    public OrdonnanceController(OrdonnanceService service, AccessControl access) {
        this.service = service;
        this.access = access;
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter le detail d'une ordonnance")
    public OrdonnanceDto consulter(@PathVariable String id) {
        OrdonnanceDto o = service.consulter(id);
        access.requirePatient(o.patientId());
        return o;
    }
}
