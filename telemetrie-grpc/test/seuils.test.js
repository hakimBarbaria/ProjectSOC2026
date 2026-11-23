import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluerMesure, normaliserMesure, validerMesure } from "../src/domain/seuils.js";
import { CentraleSurveillance } from "../src/domain/centrale.js";

const mesure = (champs) => normaliserMesure({ capteur_id: "CAP-T", patient_id: "P001", ...champs });

test("constantes normales : aucune alerte", () => {
  const alertes = evaluerMesure(mesure({ frequence_cardiaque: 72, spo2: 98, temperature: 36.7, tension_systolique: 120, tension_diastolique: 80, frequence_respiratoire: 14 }));
  assert.deepEqual(alertes, []);
});

test("une seule alerte par type, la plus prioritaire", () => {
  const alertes = evaluerMesure(mesure({ frequence_cardiaque: 130 }));
  assert.equal(alertes.length, 1);
  assert.equal(alertes[0].type, "TACHYCARDIE");
  assert.equal(alertes[0].priorite, "HAUTE");
  assert.equal(alertes[0].seuil, 120);
});

test("crise cardiaque : FC extreme ou combinaison FC + desaturation", () => {
  assert.equal(evaluerMesure(mesure({ frequence_cardiaque: 160 }))[0].type, "CRISE_CARDIAQUE");
  const combinee = evaluerMesure(mesure({ frequence_cardiaque: 125, spo2: 88 }));
  assert.equal(combinee[0].priorite, "CRITIQUE");
  assert.ok(combinee.some((a) => a.type === "CRISE_CARDIAQUE"));
  assert.ok(combinee.some((a) => a.type === "TACHYCARDIE"));
  assert.ok(combinee.some((a) => a.type === "HYPOXIE"));
});

test("detresse respiratoire et chute sont critiques", () => {
  assert.equal(evaluerMesure(mesure({ frequence_respiratoire: 34 }))[0].priorite, "CRITIQUE");
  const chute = evaluerMesure(mesure({ chute_detectee: true, acceleration_g: 3.5 }));
  assert.equal(chute[0].type, "CHUTE");
  assert.equal(chute[0].priorite, "CRITIQUE");
  assert.match(chute[0].message, /3\.5 g/);
});

test("constante absente != 0 : un capteur partiel ne declenche pas de fausse alerte", () => {
  assert.deepEqual(evaluerMesure(mesure({ temperature: 37 })), []);
});

test("validation des mesures", () => {
  assert.match(validerMesure(normaliserMesure({ patient_id: "P001", spo2: 97 })), /capteur_id/);
  assert.match(validerMesure(normaliserMesure({ capteur_id: "C", patient_id: "X1", spo2: 97 })), /patient_id/);
  assert.match(validerMesure(mesure({})), /aucune constante/);
  assert.match(validerMesure(mesure({ spo2: 140 })), /hors plage/);
  assert.equal(validerMesure(mesure({ chute_detectee: true })), null);
});

test("anti-rebond : pas de re-emission identique, mais l'aggravation passe", () => {
  let t = 1_000_000;
  const c = new CentraleSurveillance({ antiRebondMs: 30_000, horloge: () => t });
  const envoi = (fc) => c.recevoir({ capteur_id: "CAP", patient_id: "P003", frequence_cardiaque: fc }).alertes;

  assert.equal(envoi(110).length, 1); // TACHYCARDIE MOYENNE
  t += 1000;
  assert.equal(envoi(112).length, 0); // meme type, meme priorite -> filtre
  t += 1000;
  const aggravee = envoi(130); // TACHYCARDIE HAUTE -> aggravation
  assert.equal(aggravee.length, 1);
  assert.equal(aggravee[0].priorite, "HAUTE");
  t += 31_000;
  assert.equal(envoi(131).length, 1); // delai ecoule
  assert.equal(c.stats.alertesFiltrees, 1);
});

test("acquittement et liste filtree", () => {
  const c = new CentraleSurveillance();
  c.recevoir({ capteur_id: "A", patient_id: "P001", frequence_cardiaque: 160 });
  c.recevoir({ capteur_id: "B", patient_id: "P002", temperature: 38.7 });
  // FC 160 -> CRISE_CARDIAQUE (CRITIQUE) + TACHYCARDIE (HAUTE) ; 38.7 °C -> HYPERTHERMIE (MOYENNE)
  const hautes = c.listerAlertes({ priorite_min: "HAUTE" });
  assert.equal(hautes.length, 2);
  assert.ok(hautes.every((a) => a.patient_id === "P001"));
  for (const a of c.listerAlertes({ patient_id: "p001" })) c.acquitter(a.id, "Dr. Trabelsi");
  assert.equal(c.alerte(hautes[0].id).statut, "ACQUITTEE");
  assert.equal(c.alerte(hautes[0].id).acquittee_par, "Dr. Trabelsi");
  assert.equal(c.listerAlertes({ statut: "NOUVELLE" }).length, 1);
  assert.equal(c.patients().find((p) => p.patient_id === "P001").alertes_actives, 0);
});
