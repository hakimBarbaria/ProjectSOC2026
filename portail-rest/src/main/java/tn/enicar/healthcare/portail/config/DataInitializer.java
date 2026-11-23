package tn.enicar.healthcare.portail.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tn.enicar.healthcare.portail.domain.*;
import tn.enicar.healthcare.portail.domain.Enums.*;
import tn.enicar.healthcare.portail.domain.Ordonnance.LigneOrdonnance;
import tn.enicar.healthcare.portail.repository.*;

import java.time.*;
import java.util.ArrayList;
import java.util.List;

/**
 * Jeu de donnees de demonstration. Les patients P001..P004 et les medecins sont
 * coherents avec ceux des services SOAP (CNAM) et GraphQL (tableau de bord).
 * Les creneaux sont generes relativement a la date du jour.
 * Le chargement a lieu avant le demarrage du serveur web : aucune requete n'est servie sur une base vide.
 */
@Component
public class DataInitializer implements SmartInitializingSingleton {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final PatientRepository patients;
    private final MedecinRepository medecins;
    private final CreneauRepository creneaux;
    private final RendezVousRepository rendezVous;
    private final OrdonnanceRepository ordonnances;
    private final TransactionTemplate tx;

    public DataInitializer(PatientRepository patients, MedecinRepository medecins, CreneauRepository creneaux,
                           RendezVousRepository rendezVous, OrdonnanceRepository ordonnances, TransactionTemplate tx) {
        this.tx = tx;
        this.patients = patients;
        this.medecins = medecins;
        this.creneaux = creneaux;
        this.rendezVous = rendezVous;
        this.ordonnances = ordonnances;
    }

    @Override
    public void afterSingletonsInstantiated() {
        tx.executeWithoutResult(status -> charger());
    }

    private void charger() {
        if (patients.count() > 0) {
            return;
        }

        // ---------------------------------------------------------------- patients
        Patient p1 = patients.save(new Patient("P001", "Ben Ali", "Sami", LocalDate.of(1959, 4, 12), Sexe.M,
                "04512378", "CNAM-123456", "A+", "Penicilline",
                "sami.benali@mail.tn", "+21698123456", "12 Rue de Marseille", "Tunis", "1000",
                "Mouna Ben Ali", "+21655123456"));
        Patient p2 = patients.save(new Patient("P002", "Gharbi", "Leila", LocalDate.of(1981, 9, 3), Sexe.F,
                "07894561", "CNAM-654321", "O+", null,
                "leila.gharbi@mail.tn", "+21622987654", "5 Avenue Habib Bourguiba", "Ariana", "2080",
                "Youssef Gharbi", "+21697654321"));
        Patient p3 = patients.save(new Patient("P003", "Trabelsi", "Karim", LocalDate.of(1954, 1, 27), Sexe.M,
                "02345678", "CNAM-789012", "B-", "Aspirine a forte dose",
                "karim.trabelsi@mail.tn", "+21658111222", "33 Rue Ibn Khaldoun", "Ben Arous", "2013",
                "Salma Trabelsi", "+21624333444"));
        Patient p4 = patients.save(new Patient("P004", "Mejri", "Nadia", LocalDate.of(1968, 6, 18), Sexe.F,
                "05671234", "CNAM-345678", "AB+", null,
                "nadia.mejri@mail.tn", "+21699888777", "8 Rue de la Liberte", "La Marsa", "2070",
                "Ali Mejri", "+21650777666"));

        // ---------------------------------------------------------------- medecins
        Medecin trabelsi = medecins.save(new Medecin("M001", "Trabelsi", "Hichem", "Cardiologie", "Cardiologie", "+21671000101"));
        Medecin gharbi = medecins.save(new Medecin("M002", "Gharbi", "Amel", "Diabétologie", "Médecine interne", "+21671000102"));
        Medecin mejri = medecins.save(new Medecin("M003", "Mejri", "Walid", "Pneumologie", "Pneumologie", "+21671000103"));
        Medecin benSalah = medecins.save(new Medecin("M004", "Ben Salah", "Ines", "Médecine d'urgence", "Urgences", "+21671000104"));

        // ---------------------------------------------------------------- creneaux
        LocalDate today = LocalDate.now();
        List<Creneau> generes = new ArrayList<>();
        for (int d = 0; d < 21; d++) {
            LocalDate jour = today.plusDays(d);
            boolean ouvre = jour.getDayOfWeek() != DayOfWeek.SATURDAY && jour.getDayOfWeek() != DayOfWeek.SUNDAY;
            if (ouvre) {
                for (Medecin m : List.of(trabelsi, gharbi, mejri)) {
                    generes.addAll(plage(m, jour, LocalTime.of(9, 0), LocalTime.of(12, 0), 30));
                    generes.addAll(plage(m, jour, LocalTime.of(14, 0), LocalTime.of(16, 0), 30));
                }
            }
            // Les urgences consultent 7j/7, de 8h a 20h
            generes.addAll(plage(benSalah, jour, LocalTime.of(8, 0), LocalTime.of(20, 0), 60));
        }
        creneaux.saveAll(generes);

        // ---------------------------------------------------------------- rendez-vous
        // Historique (passe)
        Creneau passe1 = creneaux.save(new Creneau(trabelsi, today.minusDays(24).atTime(10, 0), today.minusDays(24).atTime(10, 30), false));
        passe1.setDisponible(false);
        rendezVous.save(new RendezVous(p1, passe1, "Suivi insuffisance cardiaque", TypeRendezVous.SUIVI,
                StatutRendezVous.TERMINE, "Ajustement du beta-bloquant"));

        Creneau passe2 = creneaux.save(new Creneau(gharbi, today.minusDays(10).atTime(9, 30), today.minusDays(10).atTime(10, 0), false));
        passe2.setDisponible(false);
        rendezVous.save(new RendezVous(p4, passe2, "Bilan HbA1c", TypeRendezVous.CONSULTATION,
                StatutRendezVous.TERMINE, "HbA1c 7.4%"));

        // A venir
        reserverPremier(trabelsi, today.plusDays(2), p1, "Controle tension et ECG", TypeRendezVous.SUIVI, StatutRendezVous.CONFIRME);
        reserverPremier(mejri, today.plusDays(5), p2, "Controle annuel asthme", TypeRendezVous.CONSULTATION, StatutRendezVous.PLANIFIE);
        reserverPremier(trabelsi, today.plusDays(1), p3, "Suivi post-infarctus", TypeRendezVous.SUIVI, StatutRendezVous.CONFIRME);
        reserverPremier(gharbi, today.plusDays(7), p4, "Teleconsultation resultats glycemie", TypeRendezVous.TELECONSULTATION, StatutRendezVous.PLANIFIE);

        // ---------------------------------------------------------------- ordonnances
        int annee = today.getYear();
        ordonnances.save(new Ordonnance("ORD-" + annee + "-0001", p1, trabelsi, today.minusDays(24), today.plusMonths(3),
                StatutOrdonnance.ACTIVE, "Surveillance de la frequence cardiaque",
                List.of(new LigneOrdonnance("Bisoprolol", "5 mg", "1 comprime le matin", 90),
                        new LigneOrdonnance("Furosemide", "40 mg", "1 comprime le matin", 30))));
        ordonnances.save(new Ordonnance("ORD-" + (annee - 1) + "-0412", p1, trabelsi, today.minusMonths(11), today.minusMonths(8),
                StatutOrdonnance.DELIVREE, null,
                List.of(new LigneOrdonnance("Bisoprolol", "2.5 mg", "1 comprime le matin", 90))));
        ordonnances.save(new Ordonnance("ORD-" + annee + "-0002", p2, mejri, today.minusMonths(5), today.plusMonths(7),
                StatutOrdonnance.ACTIVE, "En cas de crise uniquement",
                List.of(new LigneOrdonnance("Ventoline (salbutamol)", "100 µg/dose", "2 bouffees si besoin", 365))));
        ordonnances.save(new Ordonnance("ORD-" + annee + "-0003", p3, trabelsi, today.minusDays(22), today.plusMonths(6),
                StatutOrdonnance.ACTIVE, "Traitement post-infarctus - ne pas interrompre",
                List.of(new LigneOrdonnance("Aspirine (Kardegic)", "100 mg", "1 sachet par jour", 180),
                        new LigneOrdonnance("Atorvastatine", "80 mg", "1 comprime le soir", 180),
                        new LigneOrdonnance("Clopidogrel", "75 mg", "1 comprime par jour", 180))));
        ordonnances.save(new Ordonnance("ORD-" + annee + "-0004", p4, gharbi, today.minusDays(10), today.plusMonths(3),
                StatutOrdonnance.ACTIVE, "Controle HbA1c dans 3 mois",
                List.of(new LigneOrdonnance("Metformine", "850 mg", "1 comprime matin et soir", 90))));
        ordonnances.save(new Ordonnance("ORD-" + (annee - 1) + "-0301", p4, gharbi, today.minusMonths(14), today.minusMonths(11),
                StatutOrdonnance.ACTIVE, null,
                List.of(new LigneOrdonnance("Metformine", "500 mg", "1 comprime matin et soir", 90))));

        log.info("Donnees de demonstration chargees : {} patients, {} medecins, {} creneaux, {} rendez-vous, {} ordonnances",
                patients.count(), medecins.count(), creneaux.count(), rendezVous.count(), ordonnances.count());
    }

    private static List<Creneau> plage(Medecin m, LocalDate jour, LocalTime debut, LocalTime fin, int dureeMin) {
        List<Creneau> list = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        for (LocalTime t = debut; t.isBefore(fin); t = t.plusMinutes(dureeMin)) {
            LocalDateTime start = jour.atTime(t);
            if (start.isAfter(now)) {
                list.add(new Creneau(m, start, start.plusMinutes(dureeMin), false));
            }
        }
        return list;
    }

    private void reserverPremier(Medecin m, LocalDate apartir, Patient p, String motif, TypeRendezVous type,
                                 StatutRendezVous statut) {
        LocalDateTime from = apartir.atStartOfDay();
        creneaux.search(m.getId(), null, true, from, from.plusDays(14)).stream().findFirst().ifPresent(c -> {
            c.setDisponible(false);
            rendezVous.save(new RendezVous(p, c, motif, type, statut, null));
        });
    }
}
