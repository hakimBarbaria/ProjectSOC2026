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

    public OrdonnanceController(OrdonnanceService service) {
        this.service = service;
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter le detail d'une ordonnance")
    public OrdonnanceDto consulter(@PathVariable String id) {
        return service.consulter(id);
    }
}
