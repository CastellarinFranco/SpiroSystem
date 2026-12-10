package com.spirosystem.exceptions;

import lombok.Getter;

/**
 * Excepcion para reglas comerciales que pueden sobreescribirse manualmente
 * mediante confirmacion explicita del operador.
 */
@Getter
public class BusinessRuleException extends RuntimeException {

    private final String ruleCode;
    private final String confirmationField;

    public BusinessRuleException(String ruleCode, String confirmationField, String message) {
        super(message);
        this.ruleCode = ruleCode;
        this.confirmationField = confirmationField;
    }
}
