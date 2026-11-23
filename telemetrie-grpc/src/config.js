export const config = {
  httpPort: Number(process.env.HTTP_PORT ?? process.env.PORT ?? 8084),
  grpcHost: process.env.GRPC_HOST ?? "0.0.0.0",
  grpcPort: Number(process.env.GRPC_PORT ?? 50051),
  /** Une alerte de meme type et de priorite inferieure ou egale n'est pas re-emise avant ce delai. */
  alerteAntiRebondMs: Number(process.env.ALERTE_ANTI_REBOND_MS ?? 30_000),
  /** Nombre de mesures conservees en memoire par patient. */
  historiqueMesures: Number(process.env.HISTORIQUE_MESURES ?? 500),
  /** Nombre d'alertes conservees en memoire. */
  historiqueAlertes: Number(process.env.HISTORIQUE_ALERTES ?? 1000),
  /**
   * Webhook optionnel (ex. orchestrateur) notifie en POST JSON pour chaque alerte
   * de priorite >= ALERTE_WEBHOOK_PRIORITE_MIN.
   */
  alerteWebhookUrl: process.env.ALERTE_WEBHOOK_URL || null,
  alerteWebhookPrioriteMin: process.env.ALERTE_WEBHOOK_PRIORITE_MIN ?? "HAUTE",
  corsOrigins: process.env.CORS_ALLOWED_ORIGINS ?? "*"
};
