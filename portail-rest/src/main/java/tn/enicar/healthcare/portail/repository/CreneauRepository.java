package tn.enicar.healthcare.portail.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.enicar.healthcare.portail.domain.Creneau;

import java.time.LocalDateTime;
import java.util.List;

public interface CreneauRepository extends JpaRepository<Creneau, Long> {

    @Query("""
            select c from Creneau c
            where (:medecinId is null or c.medecin.id = :medecinId)
              and (:specialite is null or lower(c.medecin.specialite) = lower(:specialite))
              and (:disponible is null or c.disponible = :disponible)
              and c.debut >= :from and c.debut < :to
            order by c.debut asc
            """)
    List<Creneau> search(@Param("medecinId") String medecinId,
                         @Param("specialite") String specialite,
                         @Param("disponible") Boolean disponible,
                         @Param("from") LocalDateTime from,
                         @Param("to") LocalDateTime to);
}
