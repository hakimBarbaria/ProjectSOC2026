package tn.enicar.healthcare.portail.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.enicar.healthcare.portail.domain.Enums;
import tn.enicar.healthcare.portail.dto.Dtos.OrdonnanceDto;
import tn.enicar.healthcare.portail.repository.OrdonnanceRepository;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class OrdonnanceService {

    private final OrdonnanceRepository ordonnances;
    private final PatientService patientService;

    public OrdonnanceService(OrdonnanceRepository ordonnances, PatientService patientService) {
        this.ordonnances = ordonnances;
        this.patientService = patientService;
    }

    /** Historique des prescriptions d'un patient, de la plus recente a la plus ancienne. */
    public List<OrdonnanceDto> historique(String patientId, Enums.StatutOrdonnance statut) {
        patientService.get(patientId); // 404 si patient inconnu
        return ordonnances.findByPatientIdOrderByDateEmissionDesc(patientId).stream()
                .map(OrdonnanceDto::of)
                .filter(o -> statut == null || o.statut() == statut)
                .toList();
    }

    public OrdonnanceDto consulter(String id) {
        return OrdonnanceDto.of(ordonnances.findById(id).orElseThrow(() -> new NotFoundException("Ordonnance", id)));
    }
}
