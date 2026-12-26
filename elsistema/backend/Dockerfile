# Build stage (Java 25 + Gradle Wrapper)
FROM eclipse-temurin:25-jdk AS builder
WORKDIR /workspace

COPY gradlew ./
COPY gradle ./gradle
COPY build.gradle settings.gradle ./
RUN chmod +x gradlew && ./gradlew --no-daemon dependencies || true

COPY src ./src
RUN ./gradlew --no-daemon bootJar -x test

# Runtime stage (JRE 25, usuario no-root, optimizado para 512 MB RAM)
FROM eclipse-temurin:25-jre
WORKDIR /app

RUN groupadd --system appgroup && useradd --system --gid appgroup --create-home appuser
COPY --from=builder /workspace/build/libs/*.jar /app/app.jar
RUN chown -R appuser:appgroup /app

USER appuser

ENV SERVER_ADDRESS=0.0.0.0 \
    APP_AUTH_ENABLED=true \
    APP_AUTH_COOKIE_SECURE=true \
    APP_AUTH_TRUST_PROXY_HEADERS=true

EXPOSE 8080

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=70.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/app.jar"]
