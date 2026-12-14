package com.spirosystem.utils;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SearchNormalizerTest {

    @Test
    void normalizeForSearchRemovesDiacriticsAndLowercases() {
        assertThat(SearchNormalizer.normalizeForSearch("  Tía Sandra  ")).isEqualTo("tia sandra");
        assertThat(SearchNormalizer.normalizeForSearch("GÓMEZ")).isEqualTo("gomez");
        assertThat(SearchNormalizer.normalizeForSearch("Pingüino")).isEqualTo("pinguino");
        assertThat(SearchNormalizer.normalizeForSearch("Ñandú")).isEqualTo("nandu");
    }

    @Test
    void normalizeForSearchHandlesNullAndBlankStrings() {
        assertThat(SearchNormalizer.normalizeForSearch(null)).isEmpty();
        assertThat(SearchNormalizer.normalizeForSearch("   ")).isEmpty();
        assertThat(SearchNormalizer.normalizeForSearchOrNull(null)).isNull();
        assertThat(SearchNormalizer.normalizeForSearchOrNull("  \t ")).isNull();
        assertThat(SearchNormalizer.normalizeForSearchOrNull("Dragón")).isEqualTo("dragon");
    }

    @Test
    void normalizeForLikeEscapesWildcardsAndBang() {
        assertThat(SearchNormalizer.normalizeForLike("  100%_off! ")).isEqualTo("100!%!_off!!");
        assertThat(SearchNormalizer.normalizeForLike(null)).isEmpty();
    }
}
