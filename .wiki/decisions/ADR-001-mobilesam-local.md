# ADR-001: Segmentación local con MobileSAM (Transformers.js)

**Status:** Proposed · **Fecha:** 2026-08-10

## Contexto
El MVP debe segmentar la pared en la foto sin costo de infraestructura ni API por foto. Las opciones eran: (a) API de segmentación en la nube (SAM/Predict de pago), (b) modelo local pesado (SAM ViT-H ~2.4 GB imposible en navegador), (c) modelo local ultraligero (MobileSAM).

## Decisión
Usar **MobileSAM** (Xenova/mobile-sam, ONNX quantizado, ~40 MB) ejecutado con **Transformers.js** en un Web Worker, con runtime WASM por defecto y WebGPU si está disponible.

## Consecuencias
**Más fácil:** costo $0 por foto, privacidad total (la foto no sale del dispositivo), sin rate limits, carga única cacheada.
**Más difícil:** descarga inicial de ~40 MB en el cliente, latencia de inferencia dependiente del dispositivo; requiere degradación elegante a varita cuando no hay red o el dispositivo es lento.