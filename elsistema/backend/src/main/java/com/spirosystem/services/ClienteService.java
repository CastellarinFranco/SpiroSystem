package com.spirosystem.services;

import com.spirosystem.dto.ClienteRequest;
import com.spirosystem.dto.ClienteResponse;
import com.spirosystem.dto.ClienteResumenResponse;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.utils.SearchNormalizer;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Reglas comerciales y baja logica para el directorio liviano de clientes (RN-CL-01..04).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ClienteService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_CANALES = Set.of("whatsapp", "instagram", "ambos", "sin_contacto");
    private static final Set<String> ALLOWED_ORDENES = Set.of("recientes", "az", "za");

    private final ClienteRepository clienteRepository;

    public List<ClienteResumenResponse> listar(String q) {
        String filtro = SearchNormalizer.normalizeForLike(q);
        return clienteRepository.buscarActivos(filtro).stream()
                .map(this::toResumenResponse)
                .toList();
    }

    public PageResponse<ClienteResumenResponse> listarPaginado(
            int page,
            int size,
            String nombre,
            String whatsapp,
            String instagram,
            String canal,
            String orden
    ) {
        if (page < 0) {
            throw new BadRequestException("El numero de pagina no puede ser negativo");
        }
        if (size <= 0 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("El tamano de pagina debe estar entre 1 y " + MAX_PAGE_SIZE);
        }
        String canalNorm = normalizeFilterLower(canal);
        if (!canalNorm.isEmpty() && !ALLOWED_CANALES.contains(canalNorm)) {
            throw new BadRequestException("Canal de contacto no soportado: " + canal);
        }

        String nombreNorm = SearchNormalizer.normalizeForLike(nombre);
        String waNorm = SearchNormalizer.normalizeForLike(whatsapp);
        String igNorm = SearchNormalizer.normalizeForLike(instagram);
        String ordenNorm = normalizeFilterLower(orden);
        if (!ordenNorm.isEmpty() && !ALLOWED_ORDENES.contains(ordenNorm)) {
            throw new BadRequestException("Orden no soportado: " + orden);
        }
        Pageable pageable = PageRequest.of(page, size);

        Page<Cliente> result = switch (ordenNorm) {
            case "az" -> clienteRepository.buscarActivosPaginadosAz(nombreNorm, waNorm, igNorm, canalNorm, pageable);
            case "za" -> clienteRepository.buscarActivosPaginadosZa(nombreNorm, waNorm, igNorm, canalNorm, pageable);
            default -> clienteRepository.buscarActivosPaginadosRecientes(nombreNorm, waNorm, igNorm, canalNorm, pageable);
        };
        return PageResponse.from(result.map(this::toResumenResponse));
    }

    public ClienteResponse obtenerPorId(Long id) {
        Cliente cliente = findActiveById(id);
        return toDetailResponse(cliente, clienteRepository.obtenerResumenPedidos(id));
    }

    @Transactional
    public ClienteResponse crear(ClienteRequest request) {
        NormalizedClientData data = normalize(request);
        validateUniqueness(data.whatsapp(), data.instagram(), null);

        Cliente cliente = Cliente.builder()
                .nombreCompleto(data.nombreCompleto())
                .apodo(data.apodo())
                .whatsapp(data.whatsapp())
                .instagram(data.instagram())
                .notas(data.notas())
                .build();

        Cliente saved = clienteRepository.save(cliente);
        return toDetailResponse(saved, null);
    }

    @Transactional
    public ClienteResponse actualizar(Long id, ClienteRequest request) {
        Cliente cliente = findActiveById(id);
        NormalizedClientData data = normalize(request);
        validateUniqueness(data.whatsapp(), data.instagram(), id);

        cliente.setNombreCompleto(data.nombreCompleto());
        cliente.setApodo(data.apodo());
        cliente.setWhatsapp(data.whatsapp());
        cliente.setInstagram(data.instagram());
        cliente.setNotas(data.notas());

        Cliente saved = clienteRepository.save(cliente);
        return toDetailResponse(saved, clienteRepository.obtenerResumenPedidos(id));
    }

    @Transactional
    public void eliminar(Long id) {
        Cliente cliente = findActiveById(id);
        if (clienteRepository.countPedidosActivosEnCurso(id) > 0) {
            throw new ConflictException(
                    "No se puede eliminar el cliente porque tiene pedidos activos en curso o con saldo pendiente"
            );
        }
        cliente.markDeleted();
        clienteRepository.save(cliente);
    }

    private Cliente findActiveById(Long id) {
        return clienteRepository.findByIdAndActivoTrue(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado con id: " + id));
    }

    private void validateUniqueness(String whatsapp, String instagram, Long excludeId) {
        if (whatsapp != null) {
            boolean duplicateWhatsapp = excludeId == null
                    ? clienteRepository.existsByWhatsappAndActivoTrue(whatsapp)
                    : clienteRepository.existsByWhatsappAndActivoTrueAndIdNot(whatsapp, excludeId);
            if (duplicateWhatsapp) {
                throw new ConflictException("Ya existe un cliente activo con ese WhatsApp");
            }
        }

        if (instagram != null) {
            boolean duplicateInstagram = excludeId == null
                    ? clienteRepository.existsByInstagramIgnoreCaseAndActivoTrue(instagram)
                    : clienteRepository.existsByInstagramIgnoreCaseAndActivoTrueAndIdNot(instagram, excludeId);
            if (duplicateInstagram) {
                throw new ConflictException("Ya existe un cliente activo con ese Instagram");
            }
        }
    }

    private NormalizedClientData normalize(ClienteRequest request) {
        String nombre = trimToNull(request.nombreCompleto());
        String apodo = trimToNull(request.apodo());
        if (nombre == null && apodo == null) {
            throw new BadRequestException("Debe informar al menos el nombre completo o el apodo");
        }
        return new NormalizedClientData(
                nombre,
                apodo,
                trimToNull(request.whatsapp()),
                trimToNull(request.instagram()),
                trimToNull(request.notas())
        );
    }

    private String normalizeFilterLower(String value) {
        String trimmed = trimToNull(value);
        return trimmed != null ? trimmed.toLowerCase(Locale.ROOT) : "";
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private ClienteResumenResponse toResumenResponse(Cliente cliente) {
        return new ClienteResumenResponse(
                cliente.getId(),
                cliente.getNombreCompleto(),
                cliente.getApodo(),
                cliente.getWhatsapp(),
                cliente.getInstagram(),
                cliente.getCreatedAt()
        );
    }

    private ClienteResponse toDetailResponse(Cliente cliente, ClienteRepository.ClientePedidosResumen resumen) {
        long cantidad = resumen != null && resumen.getCantidadPedidos() != null
                ? resumen.getCantidadPedidos()
                : 0L;
        BigDecimal total = resumen != null && resumen.getTotalGastado() != null
                ? resumen.getTotalGastado()
                : BigDecimal.ZERO;
        return new ClienteResponse(
                cliente.getId(),
                cliente.getNombreCompleto(),
                cliente.getApodo(),
                cliente.getWhatsapp(),
                cliente.getInstagram(),
                cliente.getNotas(),
                cantidad,
                total,
                cliente.getCreatedAt(),
                cliente.getUpdatedAt()
        );
    }

    private record NormalizedClientData(
            String nombreCompleto,
            String apodo,
            String whatsapp,
            String instagram,
            String notas
    ) {
    }
}
