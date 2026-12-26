package com.spirosystem.services;

import com.spirosystem.dto.ClienteRequest;
import com.spirosystem.dto.ClienteResponse;
import com.spirosystem.dto.ClienteResumenResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClienteServiceTest {

    @Mock
    private ClienteRepository clienteRepository;

    @InjectMocks
    private ClienteService clienteService;

    @Test
    void listarNormalizesBlankQueryToEmptyStringAndMapsActiveClients() {
        Cliente ana = Cliente.builder()
                .id(1L)
                .nombreCompleto("Ana Gomez")
                .apodo("Anita")
                .whatsapp("3511112222")
                .instagram("@anita")
                .build();
        ana.setCreatedAt(Instant.now());

        when(clienteRepository.buscarActivos("")).thenReturn(List.of(ana));
        when(clienteRepository.buscarActivos("tia")).thenReturn(List.of(ana));

        List<ClienteResumenResponse> nulo = clienteService.listar(null);
        List<ClienteResumenResponse> sinFiltro = clienteService.listar("   ");
        List<ClienteResumenResponse> conFiltro = clienteService.listar("  Tía  ");

        assertThat(nulo).hasSize(1);
        assertThat(sinFiltro).hasSize(1);
        assertThat(conFiltro.get(0).apodo()).isEqualTo("Anita");
        verify(clienteRepository, times(2)).buscarActivos("");
        verify(clienteRepository).buscarActivos("tia");
    }

    @Test
    void obtenerPorIdReturnsAggregatedPedidoSummaryOrThrowsNotFound() {
        Cliente cliente = Cliente.builder()
                .id(5L)
                .nombreCompleto("Lucas")
                .build();
        ClienteRepository.ClientePedidosResumen resumen = mock(ClienteRepository.ClientePedidosResumen.class);
        when(resumen.getCantidadPedidos()).thenReturn(3L);
        when(resumen.getTotalGastado()).thenReturn(new BigDecimal("45500.00"));

        when(clienteRepository.findByIdAndActivoTrue(5L)).thenReturn(Optional.of(cliente));
        when(clienteRepository.obtenerResumenPedidos(5L)).thenReturn(resumen);
        when(clienteRepository.findByIdAndActivoTrue(99L)).thenReturn(Optional.empty());

        ClienteResponse response = clienteService.obtenerPorId(5L);

        assertThat(response.id()).isEqualTo(5L);
        assertThat(response.cantidadPedidos()).isEqualTo(3L);
        assertThat(response.totalGastado()).isEqualByComparingTo("45500.00");

        assertThatThrownBy(() -> clienteService.obtenerPorId(99L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void crearNormalizesTrimToNullAndSavesValidClient() {
        ClienteRequest request = new ClienteRequest("   ", "  Frida  ", "   ", " @frida.3d ", "   ");
        when(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrue("@frida.3d")).thenReturn(false);
        when(clienteRepository.save(any(Cliente.class))).thenAnswer(invocation -> {
            Cliente saved = invocation.getArgument(0);
            saved.setId(10L);
            return saved;
        });

        ClienteResponse response = clienteService.crear(request);

        ArgumentCaptor<Cliente> captor = ArgumentCaptor.forClass(Cliente.class);
        verify(clienteRepository).save(captor.capture());
        Cliente persisted = captor.getValue();

        assertThat(persisted.getNombreCompleto()).isNull();
        assertThat(persisted.getApodo()).isEqualTo("Frida");
        assertThat(persisted.getWhatsapp()).isNull();
        assertThat(persisted.getInstagram()).isEqualTo("@frida.3d");
        assertThat(persisted.getNotas()).isNull();
        assertThat(response.id()).isEqualTo(10L);
        assertThat(response.cantidadPedidos()).isZero();
        assertThat(response.totalGastado()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    @Test
    void crearRejectsDuplicateActiveWhatsappOrInstagram() {
        ClienteRequest dupWhatsapp = new ClienteRequest("Ana", null, "3511111111", null, null);
        when(clienteRepository.existsByWhatsappAndActivoTrue("3511111111")).thenReturn(true);

        assertThatThrownBy(() -> clienteService.crear(dupWhatsapp))
                .isInstanceOf(ConflictException.class);

        ClienteRequest dupInstagram = new ClienteRequest("Ana", null, null, "@AnItA", null);
        when(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrue("@AnItA")).thenReturn(true);

        assertThatThrownBy(() -> clienteService.crear(dupInstagram))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void actualizarAllowsKeepingOwnContactAndRejectsOtherActiveConflict() {
        Cliente existente = Cliente.builder()
                .id(7L)
                .nombreCompleto("Carlos")
                .whatsapp("3517777777")
                .instagram("@carlos")
                .build();
        ClienteRepository.ClientePedidosResumen resumen = mock(ClienteRepository.ClientePedidosResumen.class);
        when(resumen.getCantidadPedidos()).thenReturn(1L);
        when(resumen.getTotalGastado()).thenReturn(new BigDecimal("10000.00"));

        when(clienteRepository.findByIdAndActivoTrue(7L)).thenReturn(Optional.of(existente));
        when(clienteRepository.existsByWhatsappAndActivoTrueAndIdNot("3517777777", 7L)).thenReturn(false);
        when(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrueAndIdNot("@carlos", 7L)).thenReturn(false);
        when(clienteRepository.save(any(Cliente.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(clienteRepository.obtenerResumenPedidos(7L)).thenReturn(resumen);

        ClienteResponse updated = clienteService.actualizar(7L, new ClienteRequest("Carlos Ruiz", null, "3517777777", "@carlos", "VIP"));

        assertThat(updated.nombreCompleto()).isEqualTo("Carlos Ruiz");
        assertThat(updated.notas()).isEqualTo("VIP");

        when(clienteRepository.existsByWhatsappAndActivoTrueAndIdNot("3518888888", 7L)).thenReturn(true);
        assertThatThrownBy(() -> clienteService.actualizar(7L, new ClienteRequest("Carlos", null, "3518888888", null, null)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void eliminarPerformsLogicalDeleteWhenNoActiveOrdersAndBlocksWhenActiveOrdersExist() {
        Cliente libre = Cliente.builder().id(11L).apodo("Libre").build();
        when(clienteRepository.findByIdAndActivoTrue(11L)).thenReturn(Optional.of(libre));
        when(clienteRepository.countPedidosActivosEnCurso(11L)).thenReturn(0L);

        clienteService.eliminar(11L);

        assertThat(libre.isActivo()).isFalse();
        assertThat(libre.getDeletedAt()).isNotNull();
        verify(clienteRepository).save(libre);
        verify(clienteRepository, never()).delete(any());
        verify(clienteRepository, never()).deleteById(any());

        Cliente ocupado = Cliente.builder().id(12L).apodo("Ocupado").build();
        when(clienteRepository.findByIdAndActivoTrue(12L)).thenReturn(Optional.of(ocupado));
        when(clienteRepository.countPedidosActivosEnCurso(12L)).thenReturn(2L);

        assertThatThrownBy(() -> clienteService.eliminar(12L))
                .isInstanceOf(ConflictException.class);
        assertThat(ocupado.isActivo()).isTrue();
        assertThat(ocupado.getDeletedAt()).isNull();
    }

    @Test
    void listarPaginadoRejectsUnknownOrden() {
        assertThatThrownBy(() -> clienteService.listarPaginado(0, 10, null, null, null, null, "invalido"))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void crearRejectsMissingNombreAndApodoWithBadRequest() {
        assertThatThrownBy(() -> clienteService.crear(new ClienteRequest("   ", "  ", null, null, null)))
                .isInstanceOf(BadRequestException.class);
    }
}
