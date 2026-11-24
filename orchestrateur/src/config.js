// Every URL can be overridden by an environment variable (needed later in Docker).
export const config = {
  port: Number(process.env.PORT ?? 8085),

  soapUrl: process.env.SOAP_URL ?? "http://localhost:8081/ws",
  restUrl: process.env.REST_URL ?? "http://localhost:8082",
  graphqlUrl: process.env.GRAPHQL_URL ?? "http://localhost:8083/",
  telemetrieHttpUrl: process.env.TELEMETRIE_HTTP_URL ?? "http://localhost:8084",
  telemetrieGrpc: process.env.TELEMETRIE_GRPC ?? "localhost:50051",

  // Minimum priority of alerts that trigger the workflow
  prioriteMin: process.env.PRIORITE_MIN ?? "HAUTE",
  // Alerts for the same patient within this window are merged into the running intervention
  fusionMs: Number(process.env.FUSION_MS ?? 60000),
  timeoutMs: Number(process.env.TIMEOUT_MS ?? 5000)
};