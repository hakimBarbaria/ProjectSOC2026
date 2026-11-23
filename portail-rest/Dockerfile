# ---- Build ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

# ---- Run ----
FROM eclipse-temurin:17-jre
WORKDIR /app
RUN useradd --system --uid 1001 spring
COPY --from=build /app/target/portail-rest.jar app.jar
USER spring
# Sante : GET /actuator/health (a declarer dans docker-compose / la gateway)
EXPOSE 8082
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
