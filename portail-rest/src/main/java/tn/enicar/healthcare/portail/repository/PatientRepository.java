package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.enicar.healthcare.portail.domain.Patient;

public interface PatientRepository extends JpaRepository<Patient, String> {

    boolean existsByCin(String cin);

    boolean existsByCinAndIdNot(String cin, String id);
}
