import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { ApolloServerPluginLandingPageLocalDefault } from "@apollo/server/plugin/landingPage/default";
import { readFileSync } from "node:fs";
import { resolvers } from "./resolvers.js";
import { registerWithEureka } from "./eureka.js";

const typeDefs = readFileSync(new URL("./schema.graphql", import.meta.url), "utf-8");

const server = new ApolloServer({
  typeDefs,
  resolvers,
  introspection: true,
  plugins: [ApolloServerPluginLandingPageLocalDefault({ embed: true })]
});

const PORT = Number(process.env.PORT) || 8083;
const { url } = await startStandaloneServer(server, { listen: { port: PORT } });
console.log(`GraphQL service ready at ${url}`);

const deregister = registerWithEureka({ app: "graphql", port: PORT });
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await deregister();
    process.exit(0);
  });
}