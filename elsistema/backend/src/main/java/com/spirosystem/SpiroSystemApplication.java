package com.spirosystem;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

import java.time.Clock;

@SpringBootApplication
@ConfigurationPropertiesScan
public class SpiroSystemApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpiroSystemApplication.class, args);
    }

    @Bean
    public Clock systemUtcClock() {
        return Clock.systemUTC();
    }
}
