package tn.enicar.healthcare.web;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.ws.server.endpoint.annotation.Endpoint;
import org.springframework.ws.server.endpoint.annotation.PayloadRoot;
import org.springframework.ws.server.endpoint.annotation.RequestPayload;
import org.springframework.ws.server.endpoint.annotation.ResponsePayload;
import java.math.BigDecimal;
import tn.enicar.healthcare.generated.*;
import tn.enicar.healthcare.services.PatientService;

@Endpoint
public class PatientController {

    private static final String NS = "http://enicarthage.tn/smarthealth/patient";

    private final PatientService service;

    public PatientController(PatientService service) {
        this.service = service;
    }

    @PayloadRoot(namespace = NS, localPart = "verifierDroitsCNAMRequest")
    @ResponsePayload
    public VerifierDroitsCNAMResponse verifierDroits(@RequestPayload VerifierDroitsCNAMRequest req) {
        VerifierDroitsCNAMResponse res = new VerifierDroitsCNAMResponse();
        boolean ok = service.droitsValides(req.getPatientId(), req.getNumeroVignetteCNAM());
        res.setDroitsValides(ok);
        if (ok) {
            res.setTauxRemboursement(service.getTaux(req.getCodeActe()));
            res.setMessage("Droits valides");
        } else {
            res.setTauxRemboursement(0);
            res.setMessage("Patient non assuré ou vignette invalide");
        }
        return res;
    }

    @PayloadRoot(namespace = NS, localPart = "emettreFeuilleDeSoinsRequest")
    @ResponsePayload
    public EmettreFeuilleDeSoinsResponse emettreFeuille(@RequestPayload EmettreFeuilleDeSoinsRequest req) {
        Acte acte = service.enregistrerActe(req.getPatientId(), req.getMedecinId(),
                req.getCodeActe(), req.getDateActe(), req.getMontant());

        EmettreFeuilleDeSoinsResponse res = new EmettreFeuilleDeSoinsResponse();
        res.setNumeroFeuille(acte.getNumeroFeuille());
        res.setStatut("CERTIFIEE");
        res.setTauxRemboursement(acte.getTauxRemboursement());
        BigDecimal rembourse = service.calculerRemboursement(req.getMontant(), acte.getTauxRemboursement());
        res.setMontantRembourse(rembourse);
        return res;
    }

    @PayloadRoot(namespace = NS, localPart = "consulterHistoriqueRequest")
    @ResponsePayload
    public ConsulterHistoriqueResponse consulterHistorique(@RequestPayload ConsulterHistoriqueRequest req) {
        ConsulterHistoriqueResponse res = new ConsulterHistoriqueResponse();
        res.getActe().addAll(service.getHistorique(req.getPatientId()));
        return res;
    }
}