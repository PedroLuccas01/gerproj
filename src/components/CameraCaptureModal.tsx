"use client";

import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COMMENT_ATTACHMENT_MAX_BYTES } from "@/lib/comment-attachments";
import { Button } from "./ui";

function cameraErrorMessage(error: unknown) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return "A captura pela câmera precisa de HTTPS ou de localhost.";
  }
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "Permissão da câmera negada. Libere o acesso nas configurações do navegador.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "Nenhuma câmera encontrada neste dispositivo.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Não foi possível usar a câmera. Ela pode estar em uso por outro aplicativo.";
    }
  }
  return "Não foi possível abrir a câmera.";
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

async function captureFrame(video: HTMLVideoElement) {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("A câmera ainda não está pronta. Aguarde a imagem aparecer.");
  }

  const maxEdge = 1920;
  const edge = Math.max(sourceWidth, sourceHeight);
  const scale = edge > maxEdge ? maxEdge / edge : 1;
  const width = Math.round(sourceWidth * scale);
  const height = Math.round(sourceHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar a imagem.");
  context.drawImage(video, 0, 0, width, height);

  let quality = 0.86;
  let blob: Blob | null = null;
  while (quality >= 0.5) {
    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });
    if (blob && blob.size <= COMMENT_ATTACHMENT_MAX_BYTES) break;
    quality -= 0.12;
  }
  if (!blob || blob.size > COMMENT_ATTACHMENT_MAX_BYTES) {
    throw new Error("A foto ficou maior que 10 MB. Tente novamente.");
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new File([blob], `captura-${stamp}.jpg`, { type: "image/jpeg" });
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [activeId, setActiveId] = useState("");
  const [mirrored, setMirrored] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [capturing, setCapturing] = useState(false);

  function replacePreview(next: string | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = next;
    setPreviewUrl(next);
  }

  useEffect(() => {
    if (open) return;
    setSelectedId("");
    setActiveId("");
    setCameras([]);
    setMirrored(false);
    setReady(false);
    setError("");
    setPendingFile(null);
    setCapturing(false);
    replacePreview(null);
  }, [open]);

  useEffect(() => {
    if (!open || previewUrl) return;

    let cancelled = false;
    setError("");
    setReady(false);

    async function start() {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new Error("insecure");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: selectedId
            ? { deviceId: { exact: selectedId } }
            : { facingMode: { ideal: "environment" } },
        });
        if (cancelled) {
          stopStream(stream);
          return;
        }
        stopStream(streamRef.current);
        streamRef.current = stream;

        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings();
        setActiveId(settings?.deviceId ?? "");
        setMirrored(settings?.facingMode === "user");

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.onloadeddata = () => {
            if (!cancelled) setReady(true);
          };
          await video.play().catch(() => undefined);
        }

        const listed = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        setCameras(listed.filter((device) => device.kind === "videoinput"));
        if (video && video.videoWidth > 0) setReady(true);
      } catch (err) {
        if (cancelled) return;
        setReady(false);
        setError(
          err instanceof Error && err.message === "insecure"
            ? "A captura pela câmera precisa de HTTPS ou de localhost."
            : cameraErrorMessage(err),
        );
      }
    }

    void start();

    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [open, previewUrl, selectedId]);

  useEffect(() => {
    return () => {
      stopStream(streamRef.current);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  async function capture() {
    const video = videoRef.current;
    if (!video || capturing) return;
    setCapturing(true);
    setError("");
    try {
      const file = await captureFrame(video);
      setPendingFile(file);
      replacePreview(URL.createObjectURL(file));
      stopStream(streamRef.current);
      streamRef.current = null;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível capturar a imagem.");
    } finally {
      setCapturing(false);
    }
  }

  function retake() {
    setPendingFile(null);
    replacePreview(null);
  }

  function confirm() {
    if (!pendingFile) return;
    onCapture(pendingFile);
    onClose();
  }

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-6 dark:bg-black/70">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Fechar" onClick={onClose} />
      <div className="relative z-10 flex max-h-[100dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-surface shadow-xl sm:max-h-[min(920px,calc(100dvh-3rem))] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line-subtle px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2 className="text-lg font-semibold text-navy">Capturar imagem</h2>
            <p className="mt-0.5 text-sm text-muted">
              {previewUrl ? "Deseja anexar esta imagem?" : "Aponte a câmera e capture a foto."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm text-muted hover:bg-hover hover:text-ink"
          >
            Fechar
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
          {cameras.length > 1 && !previewUrl ? (
            <label className="block text-xs font-medium text-muted">
              Câmera
              <select
                value={selectedId || activeId}
                onChange={(event) => setSelectedId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-control px-3 py-2 text-sm text-ink outline-none focus:border-brand"
              >
                {cameras.map((camera, index) => (
                  <option key={camera.deviceId || index} value={camera.deviceId}>
                    {camera.label || `Câmera ${index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="overflow-hidden rounded-xl bg-black">
            {previewUrl ? (
              <img src={previewUrl} alt="Pré-visualização da captura" className="max-h-[60dvh] w-full object-contain" />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`max-h-[60dvh] w-full object-contain ${mirrored ? "-scale-x-100" : ""}`}
              />
            )}
          </div>

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          {!previewUrl && !error && !ready ? (
            <p className="text-sm text-muted">Abrindo a câmera...</p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line-subtle px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {previewUrl ? (
            <>
              <Button variant="secondary" onClick={retake}>
                Tirar outra
              </Button>
              <Button onClick={confirm} disabled={!pendingFile}>
                Anexar imagem
              </Button>
            </>
          ) : (
            <Button onClick={() => void capture()} disabled={!ready || capturing || Boolean(error)}>
              <Camera className="h-4 w-4" />
              {capturing ? "Capturando..." : "Capturar"}
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
