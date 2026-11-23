package tn.enicar.healthcare.portail.domain;

/**
 * Enumerations du domaine "Portail patient".
 */
public final class Enums {

    private Enums() {
    }

    public enum Sexe { M, F }

    public enum StatutRendezVous { PLANIFIE, CONFIRME, ANNULE, TERMINE }

    public enum TypeRendezVous { CONSULTATION, SUIVI, TELECONSULTATION, URGENCE }

    public enum StatutOrdonnance { ACTIVE, DELIVREE, EXPIREE }

    public enum Priorite { BASSE, MOYENNE, HAUTE, CRITIQUE }

    public enum StatutIntervention { DEPECHEE, EN_ROUTE, SUR_PLACE, TRANSPORT_HOPITAL, TERMINEE, ANNULEE }
}
