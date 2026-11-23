import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import grpc from "@grpc/grpc-js";
import { TelemetrieMedicale } from "../src/proto.js";
import { CentraleSurveillance } from "../src/domain/centrale.js";
import { demarrerServeurGrpc } from "../src/grpc/serveur.js";
import { creerApp } from "../src/http/app.js";

let centrale, serveur, client, http, baseUrl;

before(async () => {
  centrale = new CentraleSurveillance({ antiRebondMs: 30_000 });
  const r = await demarrerServeurGrpc(centrale, { host: "127.0.0.1", port: 0 });
  serveur = r.serveur;
  client = new TelemetrieMedicale(`127.0.0.1:${r.port}`, grpc.credentials.createInsecure());
  http = creerApp(centrale, { antiRebondMs: 30_000, grpcPort: r.port }).listen(0);
  await new Promise((res) => http.once("listening", res));
  baseUrl = `http://127.0.0.1:${http.address().port}/api/telemetrie`;
});

after(() => {
  client.close();
  serveur.forceShutdown();
  http.closeAllConnections();
  http.close();
});

const unaire = (methode, req) =>
  new Promise((resolve, reject) => client[methode](req, (err, res) => (err ? reject(err) : resolve(res))));

test("EnvoyerMesure (unaire) : champs optionnels absents restent absents", async () => {
  const accuse = await unaire("EnvoyerMesure", { capteur_id: "CAP-U", patient_id: "P010", temperature: 36.9 });
  assert.equal(accuse.acceptee, true);
  assert.equal(accuse.alertes.length, 0);
  const { mesures } = await unaire("DernieresConstantes", { patient_id: "P010" });
  assert.equal(mesures[0].temperature, 36.9);
  assert.equal(mesures[0].frequence_cardiaque, undefined);
});

test("EnvoyerFluxMesures (client streaming) : resume avec alertes", async () => {
  const resume = await new Promise((resolve, reject) => {
    const call = client.EnvoyerFluxMesures((err, res) => (err ? reject(err) : resolve(res)));
    call.write({ capteur_id: "CAP-F", patient_id: "P011", frequence_cardiaque: 78, spo2: 98 });
    call.write({ capteur_id: "CAP-F", patient_id: "P011", frequence_cardiaque: 165, spo2: 86 });
    call.write({ capteur_id: "CAP-F", patient_id: "P011", spo2: 500 }); // rejetee
    call.end();
  });
  assert.equal(resume.patient_id, "P011");
  assert.equal(resume.mesures_recues, 2);
  assert.equal(resume.mesures_rejetees, 1);
  assert.ok(resume.alertes_declenchees >= 2);
  assert.equal(resume.alerte_ids.length, resume.alertes_declenchees);
});

test("SurveillerEnDirect (bidirectionnel) + AbonnerAlertes (server streaming)", async () => {
  // La centrale s'abonne aux alertes critiques de P012
  const abonnement = client.AbonnerAlertes({ patient_id: "P012", priorite_min: "CRITIQUE" });
  const alerteRecue = new Promise((resolve) => abonnement.on("data", resolve));
  abonnement.on("error", () => {});
  await new Promise((r) => setTimeout(r, 100));

  const direct = client.SurveillerEnDirect();
  const accuses = [];
  const fin = new Promise((resolve) => direct.on("end", resolve));
  direct.on("data", (a) => accuses.push(a));
  direct.write({ capteur_id: "CAP-D", patient_id: "P012", frequence_cardiaque: 80 });
  direct.write({ capteur_id: "CAP-D", patient_id: "P012", chute_detectee: true, acceleration_g: 4.1 });
  direct.end();
  await fin;

  assert.equal(accuses.length, 2);
  assert.equal(accuses[0].alertes.length, 0);
  assert.equal(accuses[1].alertes[0].type, "CHUTE");

  const alerte = await alerteRecue;
  assert.equal(alerte.type, "CHUTE");
  assert.equal(alerte.priorite, "CRITIQUE");
  assert.equal(alerte.mesure.acceleration_g, 4.1);
  abonnement.cancel();

  // Acquittement via gRPC
  const acq = await unaire("AcquitterAlerte", { alerte_id: alerte.id, acquittee_par: "Dr. Ben Salah" });
  assert.equal(acq.statut, "ACQUITTEE");
  await assert.rejects(unaire("AcquitterAlerte", { alerte_id: "INCONNUE" }), (e) => e.code === grpc.status.NOT_FOUND);
});

test("ObtenirSeuils", async () => {
  const s = await unaire("ObtenirSeuils", {});
  assert.ok(s.regles.length > 10);
  assert.equal(s.delai_anti_rebond_ms, 30_000);
});

test("Passerelle HTTP : mesures, alertes, acquittement, erreurs", async () => {
  let res = await fetch(`${baseUrl}/mesures`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ capteur_id: "CAP-H", patient_id: "P013", frequence_respiratoire: 35, spo2: 87 })
  });
  assert.equal(res.status, 201);
  const accuse = await res.json();
  assert.ok(accuse.alertes.some((a) => a.type === "DETRESSE_RESPIRATOIRE" && a.priorite === "CRITIQUE"));

  res = await fetch(`${baseUrl}/alertes?patientId=P013&prioriteMin=CRITIQUE`);
  const alertes = await res.json();
  assert.ok(alertes.length >= 1);

  res = await fetch(`${baseUrl}/alertes/${alertes[0].id}/acquittement`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ acquitteePar: "Infirmier Ali" })
  });
  assert.equal((await res.json()).acquittee_par, "Infirmier Ali");

  res = await fetch(`${baseUrl}/patients/P013/constantes?limite=5`);
  assert.equal((await res.json()).mesures.length, 1);

  res = await fetch(`${baseUrl}/mesures`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(res.status, 400);
  res = await fetch(`${baseUrl}/alertes?prioriteMin=URGENT`);
  assert.equal(res.status, 400);
  res = await fetch(`${baseUrl}/alertes/NOPE`);
  assert.equal(res.status, 404);
  res = await fetch(`${baseUrl}/proto`);
  assert.match(await res.text(), /service TelemetrieMedicale/);
});

test("Passerelle HTTP : flux SSE des alertes", async () => {
  const ctrl = new AbortController();
  const res = await fetch(`${baseUrl}/flux?patientId=P014`, { signal: ctrl.signal });
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  const lecteur = res.body.getReader();
  const decodeur = new TextDecoder();

  setTimeout(() => centrale.recevoir({ capteur_id: "CAP-S", patient_id: "P014", tension_systolique: 190 }), 50);

  let tampon = "";
  while (!tampon.includes("event: alerte")) {
    const { value, done } = await lecteur.read();
    if (done) break;
    tampon += decodeur.decode(value);
  }
  ctrl.abort();
  assert.match(tampon, /event: alerte\ndata: .*"HYPERTENSION"/);
});
