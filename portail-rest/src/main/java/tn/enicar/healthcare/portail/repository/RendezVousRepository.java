package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.enicar.healthcare.portail.domain.Enums;
import tn.enicar.healthcare.portail.domain.RendezVous;

import java.util.List;

public interface RendezVousRepository extends JpaRepository<RendezVous, Long> {

    @Query("""
            select r from RendezVous r
            where (:patientId is null or r.patient.id = :patientId)
              and (:medecinId is null or r.creneau.medecin.id = :medecinId)
              and (:statut is null or r.statut = :statut)
            order by r.creneau.debut asc
            """)
    List<RendezVous> search(@Param("patientId") String patientId,
                            @Param("medecinId") String medecinId,
                            @Param("statut") Enums.StatutRendezVous statut);
}
