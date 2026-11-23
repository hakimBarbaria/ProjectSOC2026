import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import { fileURLToPath } from "node:url";

export const PROTO_PATH = fileURLToPath(new URL("../proto/telemetrie.proto", import.meta.url));

export const LOADER_OPTIONS = {
  keepCase: true,
  longs: Number,
  enums: String,
  defaults: true,
  oneofs: false
};

const definition = protoLoader.loadSync(PROTO_PATH, LOADER_OPTIONS);
const pkg = grpc.loadPackageDefinition(definition).smarthealth.telemetrie.v1;

/** Constructeur client / definition de service gRPC. */
export const TelemetrieMedicale = pkg.TelemetrieMedicale;
