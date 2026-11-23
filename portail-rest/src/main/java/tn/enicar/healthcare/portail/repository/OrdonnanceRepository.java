package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.enicar.healthcare.portail.domain.Ordonnance;

import java.util.List;

public interface OrdonnanceRepository extends JpaRepository<Ordonnance, String> {

    List<Ordonnance> findByPatientIdOrderByDateEmissionDesc(String patientId);
}
