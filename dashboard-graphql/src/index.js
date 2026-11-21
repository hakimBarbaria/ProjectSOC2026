import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { readFileSync } from "node:fs";
import { resolvers } from "./resolvers.js";

const typeDefs = readFileSync(new URL("./schema.graphql", import.meta.url), "utf-8");

const server = new ApolloServer({ typeDefs, resolvers });

const PORT = Number(process.env.PORT) || 8083;
const { url } = await startStandaloneServer(server, { listen: { port: PORT } });
console.log(`GraphQL service ready at ${url}`);