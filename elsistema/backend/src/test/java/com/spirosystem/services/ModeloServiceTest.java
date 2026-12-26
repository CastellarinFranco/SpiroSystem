package com.spirosystem.services;

import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.entities.Modelo;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ModeloRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ModeloServiceTest {

    @Mock
    private ModeloRepository modeloRepository;

    @InjectMocks
    private ModeloService modeloService;

    @Test
    void listarNormalizesBlankFiltersToEmptyStringAndMapsResponses() {
        Modelo dragon = Modelo.builder()
                .id(1L)
                .nombre("Dragon Articulado")
                .categoria("Decoracion")
                .build();
        dragon.setCreatedAt(Instant.now());

        when(modeloRepository.buscarActivos("", "")).thenReturn(List.of(dragon));
        when(modeloRepository.buscarActivos("dragon", "decoracion")).thenReturn(List.of(dragon));

        assertThat(modeloService.listar(null, null)).hasSize(1);
        assertThat(modeloService.listar("  ", "   ")).hasSize(1);
        List<ModeloResponse> filtered = modeloService.listar("  Dragón ", " Decoración ");

        assertThat(filtered).hasSize(1);
        assertThat(filtered.get(0).nombre()).isEqualTo("Dragon Articulado");
        verify(modeloRepository, times(2)).buscarActivos("", "");
        verify(modeloRepository).buscarActivos("dragon", "decoracion");
    }

    @Test
    void obtenerPorIdReturnsActiveModelOrThrowsNotFound() {
        Modelo modelo = Modelo.builder().id(2L).nombre("Llavero Goku").build();
        when(modeloRepository.findByIdAndActivoTrue(2L)).thenReturn(Optional.of(modelo));
        when(modeloRepository.findByIdAndActivoTrue(99L)).thenReturn(Optional.empty());

        ModeloResponse response = modeloService.obtenerPorId(2L);
        assertThat(response.id()).isEqualTo(2L);
        assertThat(response.nombre()).isEqualTo("Llavero Goku");

        assertThatThrownBy(() -> modeloService.obtenerPorId(99L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void crearAllowsMinimalModelWithNombreOnlyAndNormalizesBlankOptionalsToNull() {
        ModeloRequest request = new ModeloRequest("  Maceta Groot  ", "  ", "", "   ", null, "  ");
        when(modeloRepository.save(any(Modelo.class))).thenAnswer(invocation -> {
            Modelo saved = invocation.getArgument(0);
            saved.setId(10L);
            return saved;
        });

        ModeloResponse response = modeloService.crear(request);

        ArgumentCaptor<Modelo> captor = ArgumentCaptor.forClass(Modelo.class);
        verify(modeloRepository).save(captor.capture());
        Modelo persisted = captor.getValue();

        assertThat(persisted.getNombre()).isEqualTo("Maceta Groot");
        assertThat(persisted.getCategoria()).isNull();
        assertThat(persisted.getUrlOrigen()).isNull();
        assertThat(persisted.getRutaArchivoLocal()).isNull();
        assertThat(persisted.getUrlPublicidadDrive()).isNull();
        assertThat(persisted.getNotasTecnicas()).isNull();
        assertThat(response.id()).isEqualTo(10L);
    }

    @Test
    void actualizarUpdatesLinksLocalPathAndNotesOrThrowsNotFound() {
        Modelo existente = Modelo.builder().id(5L).nombre("Soporte Celular").build();
        when(modeloRepository.findByIdAndActivoTrue(5L)).thenReturn(Optional.of(existente));
        when(modeloRepository.save(any(Modelo.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(modeloRepository.findByIdAndActivoTrue(404L)).thenReturn(Optional.empty());

        ModeloResponse updated = modeloService.actualizar(5L, new ModeloRequest(
                " Soporte Celular Pro ",
                " Accesorios ",
                " https://makerworld.com/en/models/555 ",
                " D:\\Spiro\\STL\\soporte.stl ",
                " https://drive.google.com/drive/folders/xyz ",
                " 20% relleno gyroid "
        ));

        assertThat(updated.nombre()).isEqualTo("Soporte Celular Pro");
        assertThat(updated.categoria()).isEqualTo("Accesorios");
        assertThat(updated.urlOrigen()).isEqualTo("https://makerworld.com/en/models/555");
        assertThat(updated.rutaArchivoLocal()).isEqualTo("D:\\Spiro\\STL\\soporte.stl");
        assertThat(updated.urlPublicidadDrive()).isEqualTo("https://drive.google.com/drive/folders/xyz");
        assertThat(updated.notasTecnicas()).isEqualTo("20% relleno gyroid");

        assertThatThrownBy(() -> modeloService.actualizar(404L, new ModeloRequest("X", null, null, null, null, null)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void eliminarMarksModelDeletedWithoutPhysicalDeleteOrThrowsNotFound() {
        Modelo modelo = Modelo.builder().id(7L).nombre("Mate Dragon").build();
        when(modeloRepository.findByIdAndActivoTrue(7L)).thenReturn(Optional.of(modelo));
        when(modeloRepository.findByIdAndActivoTrue(999L)).thenReturn(Optional.empty());

        modeloService.eliminar(7L);

        assertThat(modelo.isActivo()).isFalse();
        assertThat(modelo.getDeletedAt()).isNotNull();
        verify(modeloRepository).save(modelo);
        verify(modeloRepository, never()).delete(any());
        verify(modeloRepository, never()).deleteById(any());

        assertThatThrownBy(() -> modeloService.eliminar(999L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void crearRejectsBlankNombreWithBadRequest() {
        assertThatThrownBy(() -> modeloService.crear(new ModeloRequest("   ", null, null, null, null, null)))
                .isInstanceOf(BadRequestException.class);
    }
}
