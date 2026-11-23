"use client";

import type { IScannerControls } from "@zxing/browser";
import { Camera, CameraOff, Check, Copy, ImageUp, Link2, ScanQrCode, SwitchCamera, Type, Wifi } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { classifyQrContent, type QrContent } from "@/lib/qrContent";
import { useApp } from "@/store/AppProvider";
import { setPendingCheck } from "@/store/scanSession";

type ErrKey = "permission" | "notFound" | "busy" | "insecure" | "unsupported" | "decode" | "generic";
type State = { kind: "idle" } | { kind: "starting" } | { kind: "scanning" } | { kind: "error"; key: ErrKey } | { kind: "found"; content: QrContent };

function mapCameraError(e: unknown): ErrKey {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "permission";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "notFound";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "generic";
}

async function loadReader() {
  const { BrowserQRCodeReader } = await import("@zxing/browser");
  return BrowserQRCodeReader;
}

export function QrScanner() {
  const { d, t } = useApp();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(-1);
  const [copied, setCopied] = useState(false);

  const stop = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const handleText = useCallback(
    (raw: string) => {
      stop();
      const content = classifyQrContent(raw);
      setState({ kind: "found", content });
      // Ссылку НЕ открываем: передаём её на проверку.
      if (content.type === "url" && content.url) {
        const url = content.url;
        setTimeout(() => {
          setPendingCheck(url, "qr");
          router.push("/check");
        }, 1200);
      }
    },
    [router, stop],
  );

  const start = useCallback(
    async (idx = deviceIdx) => {
      if (!window.isSecureContext) return setState({ kind: "error", key: "insecure" });
      if (!navigator.mediaDevices?.getUserMedia) return setState({ kind: "error", key: "unsupported" });
      stop();
      setState({ kind: "starting" });
      try {
        const Reader = await loadReader();
        const reader = new Reader(undefined, { delayBetweenScanAttempts: 150 });
        const video = videoRef.current ?? undefined;
        const cb = (result: { getText(): string } | undefined) => {
          if (result) handleText(result.getText());
        };
        const deviceId = idx >= 0 ? devices[idx]?.deviceId : undefined;
        controlsRef.current = deviceId
          ? await reader.decodeFromVideoDevice(deviceId, video, cb)
          : await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video, cb);
        setState((s) => (s.kind === "found" ? s : { kind: "scanning" }));
        if (!devices.length) Reader.listVideoInputDevices().then(setDevices).catch(() => undefined);
      } catch (e) {
        stop();
        setState({ kind: "error", key: mapCameraError(e) });
      }
    },
    [deviceIdx, devices, handleText, stop],
  );

  const switchCamera = () => {
    if (devices.length < 2) return;
    const next = (deviceIdx + 1) % devices.length;
    setDeviceIdx(next);
    void start(next);
  };

  const onFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) return setState({ kind: "error", key: "decode" });
    stop();
    const url = URL.createObjectURL(file);
    try {
      const Reader = await loadReader();
      const res = await new Reader().decodeFromImageUrl(url);
      handleText(res.getText());
    } catch {
      setState({ kind: "error", key: "decode" });
    } finally {
      URL.revokeObjectURL(url);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const live = state.kind === "scanning" || state.kind === "starting";
  const found = state.kind === "found" ? state.content : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Card className="p-3 sm:p-4">
        <div className="relative aspect-square w-full overflow-hidden rounded-[22px] border border-line bg-black/60">
          <video ref={videoRef} className={live ? "size-full object-cover" : "hidden"} muted playsInline aria-label={d.qr.title} />
          {!live && (
            <div className="absolute inset-0 grid place-items-center text-muted">
              {found ? <Check className="size-16 text-safe-ink" /> : <ScanQrCode className="size-20 opacity-40" />}
            </div>
          )}
          {/* рамка прицела */}
          <div className="pointer-events-none absolute inset-[14%]" aria-hidden>
            {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl"].map((c) => (
              <span key={c} className={`absolute size-10 border-accent ${c}`} />
            ))}
            {live && <span className="cq-scanline absolute inset-x-2 h-0.5 rounded-full bg-accent shadow-[0_0_16px_4px_var(--cq-accent)]" />}
          </div>
          {state.kind === "scanning" && (
            <p className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold text-white drop-shadow">{d.qr.scanning}</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {state.kind === "scanning" ? (
            <Button variant="secondary" icon={<CameraOff className="size-4" />} onClick={() => { stop(); setState({ kind: "idle" }); }}>
              {d.qr.stop}
            </Button>
          ) : (
            <Button icon={<Camera className="size-4" />} onClick={() => start()} loading={state.kind === "starting"}>
              {found ? d.qr.scanAgain : d.qr.start}
            </Button>
          )}
          {state.kind === "scanning" && devices.length > 1 && (
            <Button variant="secondary" icon={<SwitchCamera className="size-4" />} onClick={switchCamera}>
              {d.qr.switchCamera}
            </Button>
          )}
          <Button variant="secondary" icon={<ImageUp className="size-4" />} onClick={() => fileRef.current?.click()}>
            {d.qr.upload}
          </Button>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <p className="mt-3 text-xs text-muted">{d.qr.privacy}</p>
      </Card>

      <div className="space-y-4">
        {state.kind === "error" && (
          <Card className="border-danger/30">
            <p className="font-semibold text-danger-ink">{d.qr.errors[state.key]}</p>
            <p className="mt-1 text-sm text-muted">{d.qr.uploadHint}</p>
          </Card>
        )}
        {found && (
          <Card className="animate-fade-up">
            <div className="flex items-center gap-2">
              <Badge tone={found.type === "url" ? "accent" : "unknown"}>
                {found.type === "url" ? <Link2 className="size-3.5" /> : found.type === "wifi" ? <Wifi className="size-3.5" /> : <Type className="size-3.5" />}
                {d.qr.typeLabel[found.type]}
              </Badge>
              <span className="text-sm font-bold text-fg">{found.type === "url" ? d.qr.foundUrl : d.qr.foundText}</span>
            </div>
            <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-input/70 p-3 font-mono text-sm text-fg break-url">
              {found.type === "wifi" ? found.text.replace(/(;P:)((?:\\.|[^;])*)/i, "$1••••••") : found.text}
            </pre>
            {found.type === "url" ? (
              <>
                <p className="mt-3 text-sm text-muted">{d.result.neverOpen}</p>
                <Button
                  className="mt-3 w-full"
                  icon={<ScanQrCode className="size-4" />}
                  onClick={() => {
                    setPendingCheck(found.url!, "qr");
                    router.push("/check");
                  }}
                >
                  {d.qr.checkingAuto}
                </Button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm text-muted">{found.type === "wifi" ? t(d.qr.wifiNote, { ssid: found.ssid ?? "" }) : d.qr.textNote}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  icon={<Copy className="size-4" />}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(found.text);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  {copied ? d.common.copied : d.common.copy}
                </Button>
              </>
            )}
          </Card>
        )}
        {!found && state.kind !== "error" && (
          <Card>
            <p className="text-sm leading-relaxed text-muted">{d.qr.subtitle}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{d.qr.uploadHint}</p>
          </Card>
        )}
      </div>
    </div>
  );
}
