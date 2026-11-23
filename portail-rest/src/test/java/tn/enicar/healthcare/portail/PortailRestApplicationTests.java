package tn.enicar.healthcare.portail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PortailRestApplicationTests {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Test
    void listePatientsEtProfil() throws Exception {
        mvc.perform(get("/api/patients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)));

        mvc.perform(get("/api/patients/P001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nom").value("Ben Ali"))
                .andExpect(jsonPath("$.numeroVignetteCNAM").value("CNAM-123456"))
                .andExpect(jsonPath("$.coordonnees.ville").value("Tunis"));

        mvc.perform(get("/api/patients/P999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Ressource introuvable"));
    }

    @Test
    void cycleDeVieRendezVous() throws Exception {
        long creneauId = premierCreneauLibre("Cardiologie");

        // Prise de rendez-vous
        MvcResult created = mvc.perform(post("/api/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":"P002","creneauId":%d,"motif":"Palpitations"}
                                """.formatted(creneauId)))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", containsString("/api/rendez-vous/")))
                .andExpect(jsonPath("$.statut").value("PLANIFIE"))
                .andExpect(jsonPath("$.creneau.disponible").value(false))
                .andReturn();
        long rdvId = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // Double reservation refusee
        mvc.perform(post("/api/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":"P001","creneauId":%d,"motif":"Test"}
                                """.formatted(creneauId)))
                .andExpect(status().isConflict());

        // Modification : changement de creneau, l'ancien est libere
        long autreCreneau = premierCreneauLibre("Cardiologie");
        mvc.perform(put("/api/rendez-vous/" + rdvId).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"creneauId":%d,"motif":"Palpitations + essoufflement","statut":"CONFIRME"}
                                """.formatted(autreCreneau)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.creneau.id").value(autreCreneau))
                .andExpect(jsonPath("$.statut").value("CONFIRME"));
        mvc.perform(get("/api/creneaux/" + creneauId))
                .andExpect(jsonPath("$.disponible").value(true));

        // Annulation : le creneau redevient disponible et le RDV n'est plus modifiable
        mvc.perform(patch("/api/rendez-vous/" + rdvId + "/annulation"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("ANNULE"));
        mvc.perform(get("/api/creneaux/" + autreCreneau))
                .andExpect(jsonPath("$.disponible").value(true));
        mvc.perform(put("/api/rendez-vous/" + rdvId).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motif\":\"x\"}"))
                .andExpect(status().isConflict());

        // Suppression
        mvc.perform(delete("/api/rendez-vous/" + rdvId)).andExpect(status().isNoContent());
        mvc.perform(get("/api/rendez-vous/" + rdvId)).andExpect(status().isNotFound());
    }

    @Test
    void validationDesRequetes() throws Exception {
        mvc.perform(post("/api/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"patientId\":\"P001\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erreurs.creneauId").exists())
                .andExpect(jsonPath("$.erreurs.motif").exists());

        mvc.perform(patch("/api/patients/P001/coordonnees").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coordonnees\":{\"email\":\"pas-un-email\"}}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void miseAJourPartielleDesCoordonnees() throws Exception {
        mvc.perform(patch("/api/patients/P002/coordonnees").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"coordonnees":{"telephone":"+21629000111","ville":"Tunis"}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coordonnees.telephone").value("+21629000111"))
                .andExpect(jsonPath("$.coordonnees.ville").value("Tunis"))
                // champs non fournis inchanges
                .andExpect(jsonPath("$.coordonnees.email").value("leila.gharbi@mail.tn"))
                .andExpect(jsonPath("$.contactUrgence.nom").value("Youssef Gharbi"));
    }

    @Test
    void historiqueDesPrescriptions() throws Exception {
        mvc.perform(get("/api/patients/P001/prescriptions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].lignes[0].medicament").value("Bisoprolol"));

        // Une ordonnance active dont la validite est depassee est rapportee comme EXPIREE
        mvc.perform(get("/api/patients/P004/prescriptions").param("statut", "EXPIREE"))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void fluxUrgence() throws Exception {
        mvc.perform(post("/api/urgences/rendez-vous").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":"P003","specialite":"Cardiologie","motif":"Tachycardie > 140 bpm","priorite":"CRITIQUE","alerteId":"ALR-42"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("URGENCE"))
                .andExpect(jsonPath("$.statut").value("CONFIRME"))
                .andExpect(jsonPath("$.creneau.medecin.specialite").value("Cardiologie"))
                .andExpect(jsonPath("$.notes", containsString("ALR-42")));

        mvc.perform(post("/api/urgences/ambulances").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":"P003","motif":"Suspicion d'infarctus","priorite":"CRITIQUE"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.statut").value("DEPECHEE"))
                .andExpect(jsonPath("$.adresse", containsString("Ben Arous")))
                .andExpect(jsonPath("$.delaiEstimeMinutes").value(8))
                .andExpect(jsonPath("$.vehicule").value("AMB-TUN-01"));

        mvc.perform(patch("/api/urgences/ambulances/1/statut").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"TERMINEE\"}"))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/urgences/ambulances/1/statut").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"statut\":\"EN_ROUTE\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void documentationOpenApiExposee() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/rendez-vous']").exists());
    }

    private long premierCreneauLibre(String specialite) throws Exception {
        String body = mvc.perform(get("/api/creneaux").param("specialite", specialite))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode first = json.readTree(body).get(0);
        return first.get("id").asLong();
    }
}
