package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.enicar.healthcare.portail.domain.Enums;
import tn.enicar.healthcare.portail.domain.InterventionAmbulance;

import java.util.Collection;
import java.util.List;

public interface InterventionAmbulanceRepository extends JpaRepository<InterventionAmbulance, Long> {

    List<InterventionAmbulance> findAllByOrderByDateDemandeDesc();

    List<InterventionAmbulance> findByPatientIdOrderByDateDemandeDesc(String patientId);

    List<InterventionAmbulance> findByStatutIn(Collection<Enums.StatutIntervention> statuts);
}
