package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.enicar.healthcare.portail.domain.Medecin;

import java.util.List;

public interface MedecinRepository extends JpaRepository<Medecin, String> {

    List<Medecin> findBySpecialiteIgnoreCase(String specialite);
}
