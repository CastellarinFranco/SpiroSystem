package com.spirosystem.utils;

import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Reloj de negocio compartido en zona horaria Argentina para evitar desfases con UTC.
 */
public final class BusinessTime {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("America/Argentina/Buenos_Aires");

    private BusinessTime() {
    }

    public static LocalDate today() {
        return LocalDate.now(BUSINESS_ZONE);
    }
}
