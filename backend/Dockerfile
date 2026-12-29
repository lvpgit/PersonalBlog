FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src/main src/main
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
RUN useradd --uid 10001 --create-home --user-group blog \
    && install -d -o blog -g blog /app/uploads
COPY --from=build /app/target/blog.jar .
USER blog
EXPOSE 18086
ENTRYPOINT ["java", "-jar", "blog.jar"]
