package tn.enicar.healthcare.services;

import org.springframework.stereotype.Service;

import tn.enicar.healthcare.generated.Acte;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class PatientService {

	private final Map<String, String> assures = Map.of(
	        "P001", "CNAM-123456",
	        "P002", "CNAM-654321",
	        "P003", "CNAM-789012",
	        "P004", "CNAM-345678"
	);

    private final Map<String, Integer> tauxParActe = Map.of(
            "C", 80, 
            "CS", 80, 
            "K", 50,
            "B", 50
    );

    private final Map<String, List<Acte>> historique = new HashMap<>();
    private final AtomicInteger seq = new AtomicInteger(1000);

    public boolean droitsValides(String patientId, String vignette) {
        // Map.of(...) throws on null keys: guard so a missing field gives "droits invalides", not a SOAP fault
        return patientId != null && vignette != null && vignette.equals(assures.get(patientId));
    }

    public int getTaux(String codeActe) {
        return codeActe == null ? 0 : tauxParActe.getOrDefault(codeActe, 0);
    }

    public Acte enregistrerActe(String patientId, String medecinId, String codeActe,
                                javax.xml.datatype.XMLGregorianCalendar date, BigDecimal montant) {
        Acte acte = new Acte();
        acte.setNumeroFeuille("FS-" + seq.incrementAndGet());
        acte.setCodeActe(codeActe);
        acte.setMedecinId(medecinId);
        acte.setDateActe(date);
        acte.setMontant(montant);
        acte.setTauxRemboursement(getTaux(codeActe));
        historique.computeIfAbsent(patientId, k -> new CopyOnWriteArrayList<>()).add(acte);
        return acte;
    }

    public BigDecimal calculerRemboursement(BigDecimal montant, int taux) {
        return montant.multiply(BigDecimal.valueOf(taux))
                .divide(BigDecimal.valueOf(100), 3, RoundingMode.HALF_UP);
    }

    public List<Acte> getHistorique(String patientId) {
        return patientId == null ? List.of() : historique.getOrDefault(patientId, List.of());
    }
}