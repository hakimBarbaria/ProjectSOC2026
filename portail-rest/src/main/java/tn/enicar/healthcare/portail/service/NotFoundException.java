package tn.enicar.healthcare.portail.service;

/** Ressource introuvable (HTTP 404). */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String ressource, Object id) {
        super(ressource + " '" + id + "' introuvable");
    }
}
