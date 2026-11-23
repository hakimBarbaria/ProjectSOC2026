import { rangPriorite } from "./seuils.js";

/**
 * Notifie un endpoint HTTP externe (ex. l'orchestrateur du workflow d'urgence)
 * a chaque alerte de priorite suffisante. Envoi "fire-and-forget" avec 2 tentatives.
 */
export function brancherWebhook(centrale, { url, prioriteMin = "HAUTE", log = console.log }) {
  if (!url) return;
  const min = rangPriorite(prioriteMin);
  centrale.on("alerte", async (alerte) => {
    if (rangPriorite(alerte.priorite) < min) return;
    for (let essai = 1; essai <= 2; essai++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(alerte),
          signal: AbortSignal.timeout(3000)
        });
        if (res.ok) return;
        log(`[webhook] ${url} a repondu ${res.status} pour ${alerte.id}`);
      } catch (e) {
        log(`[webhook] echec d'envoi de ${alerte.id} (essai ${essai}) : ${e.message}`);
      }
    }
  });
  log(`[webhook] alertes >= ${prioriteMin} transmises a ${url}`);
}
