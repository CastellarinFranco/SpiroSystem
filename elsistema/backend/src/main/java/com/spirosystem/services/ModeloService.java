package com.spirosystem.services;

import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.entities.Modelo;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ModeloRepository;
import com.spirosystem.utils.SearchNormalizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Reglas de negocio y baja logica segura para la biblioteca de modelos 3D (RN-MO-01, RN-MO-03).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ModeloService {

    private final ModeloRepository modeloRepository;

    public List<ModeloResponse> listar(String q, String categoria) {
        return modeloRepository.buscarActivos(
                        SearchNormalizer.normalizeForLike(q),
                        SearchNormalizer.normalizeForSearch(categoria)
                ).stream()
                .map(this::toResponse)
                .toList();
    }

    public ModeloResponse obtenerPorId(Long id) {
        return toResponse(findActiveById(id));
    }

    @Transactional
    public ModeloResponse crear(ModeloRequest request) {
        NormalizedModelData data = normalize(request);
        Modelo modelo = Modelo.builder()
                .nombre(data.nombre())
                .categoria(data.categoria())
                .urlOrigen(data.urlOrigen())
                .rutaArchivoLocal(data.rutaArchivoLocal())
                .urlPublicidadDrive(data.urlPublicidadDrive())
                .notasTecnicas(data.notasTecnicas())
                .build();
        return toResponse(modeloRepository.save(modelo));
    }

    @Transactional
    public ModeloResponse actualizar(Long id, ModeloRequest request) {
        Modelo modelo = findActiveById(id);
        NormalizedModelData data = normalize(request);

        modelo.setNombre(data.nombre());
        modelo.setCategoria(data.categoria());
        modelo.setUrlOrigen(data.urlOrigen());
        modelo.setRutaArchivoLocal(data.rutaArchivoLocal());
        modelo.setUrlPublicidadDrive(data.urlPublicidadDrive());
        modelo.setNotasTecnicas(data.notasTecnicas());

        return toResponse(modeloRepository.save(modelo));
    }

    @Transactional
    public void eliminar(Long id) {
        Modelo modelo = findActiveById(id);
        modelo.markDeleted();
        modeloRepository.save(modelo);
    }

    private Modelo findActiveById(Long id) {
        return modeloRepository.findByIdAndActivoTrue(id)
                .orElseThrow(() -> new ResourceNotFoundException("Modelo no encontrado con id: " + id));
    }

    private NormalizedModelData normalize(ModeloRequest request) {
        String nombre = trimToNull(request.nombre());
        if (nombre == null) {
            throw new BadRequestException("El nombre del modelo es obligatorio");
        }
        return new NormalizedModelData(
                nombre,
                trimToNull(request.categoria()),
                trimToNull(request.urlOrigen()),
                trimToNull(request.rutaArchivoLocal()),
                trimToNull(request.urlPublicidadDrive()),
                trimToNull(request.notasTecnicas())
        );
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private ModeloResponse toResponse(Modelo modelo) {
        return new ModeloResponse(
                modelo.getId(),
                modelo.getNombre(),
                modelo.getCategoria(),
                modelo.getUrlOrigen(),
                modelo.getRutaArchivoLocal(),
                modelo.getUrlPublicidadDrive(),
                modelo.getNotasTecnicas(),
                modelo.getCreatedAt(),
                modelo.getUpdatedAt()
        );
    }

    private record NormalizedModelData(
            String nombre,
            String categoria,
            String urlOrigen,
            String rutaArchivoLocal,
            String urlPublicidadDrive,
            String notasTecnicas
    ) {
    }
}
