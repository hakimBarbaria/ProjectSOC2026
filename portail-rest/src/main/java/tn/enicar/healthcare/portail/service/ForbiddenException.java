package tn.enicar.healthcare.portail.service;

/** L'appelant est authentifie mais n'a pas le droit d'acceder a cette ressource (HTTP 403). */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
