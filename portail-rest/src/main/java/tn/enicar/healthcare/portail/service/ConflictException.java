package tn.enicar.healthcare.portail.service;

/** Regle metier violee : creneau deja pris, rendez-vous passe, doublon... (HTTP 409). */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
