import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode, Search, ShieldAlert, X } from 'lucide-react';
import jsQR from 'jsqr';
import type { GoldTransaction, Language } from '../types/domain';
import { formatGrams, formatXof } from '../utils/goldMath';
import { t } from '../utils/i18n';

interface ParsedQrInfo {
  isValidFormat: boolean;
  receiptNumber: string;
  txType?: string;
  grossWeight?: string;
  carat?: string;
  total?: string;
  date?: string;
  shopName?: string;
}

function parseSanugoldQrPayload(raw: string): ParsedQrInfo {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { isValidFormat: false, receiptNumber: '' };
  }
  const parts = trimmed.split('|').map((p) => p.trim());
  if (parts[0]?.toUpperCase() === 'SANUGOLD' && parts.length >= 2 && parts[1]) {
    return {
      isValidFormat: true,
      receiptNumber: parts[1],
      txType: parts[2] || undefined,
      grossWeight: parts[3] || undefined,
      carat: parts[4] || undefined,
      total: parts[5] || undefined,
      date: parts[6] || undefined,
      shopName: parts[7] || undefined,
    };
  }
  return {
    isValidFormat: false,
    receiptNumber: trimmed,
  };
}

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  transactions: GoldTransaction[];
  lang: Language;
  onSelectTransaction: (tx: GoldTransaction) => void;
}

export function QrScannerModal({
  open,
  onClose,
  transactions,
  lang,
  onSelectTransaction,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [manualInput, setManualInput] = useState<string>('');
  const [scannedRaw, setScannedRaw] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setScannedRaw(null);
    setManualInput('');

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) {
          setCameraError(t(lang, 'qrCameraStartError'));
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);

        type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
          detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
        const nativeDetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
          .BarcodeDetector;
        const detector = nativeDetectorCtor
          ? (() => {
              try {
                return new nativeDetectorCtor({ formats: ['qr_code'] });
              } catch {
                return null;
              }
            })()
          : null;

        let lastScanAt = 0;

        const tick = async (ts: number) => {
          if (cancelled || !videoRef.current || !streamRef.current) return;
          const video = videoRef.current;

          if (video.readyState >= 2 && ts - lastScanAt > 180) {
            lastScanAt = ts;
            let detectedValue: string | null = null;

            if (detector) {
              try {
                const hits = await detector.detect(video);
                const val = hits[0]?.rawValue?.trim();
                if (val) detectedValue = val;
              } catch {
                // fallback to jsQR below
              }
            }

            if (!detectedValue && canvasRef.current && video.videoWidth > 0 && video.videoHeight > 0) {
              const canvas = canvasRef.current;
              const targetW = Math.min(640, video.videoWidth);
              const scale = targetW / video.videoWidth;
              const targetH = Math.max(1, Math.round(video.videoHeight * scale));
              if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, targetW, targetH);
                const imageData = ctx.getImageData(0, 0, targetW, targetH);
                const code = jsQR(imageData.data, targetW, targetH, {
                  inversionAttempts: 'dontInvert',
                });
                if (code?.data?.trim()) {
                  detectedValue = code.data.trim();
                }
              }
            }

            if (detectedValue && !cancelled) {
              setScannedRaw(detectedValue);
              setManualInput(detectedValue);
              stopCamera();
              return;
            }
          }

          if (!cancelled && streamRef.current) {
            rafRef.current = requestAnimationFrame((nextTs) => {
              void tick(nextTs);
            });
          }
        };

        rafRef.current = requestAnimationFrame((nextTs) => {
          void tick(nextTs);
        });
      } catch {
        if (!cancelled) {
          setCameraError(t(lang, 'qrCameraStartError'));
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, lang, stopCamera]);

  if (!open) return null;

  const activeQuery = (scannedRaw ?? '').trim();
  const parsed = parseSanugoldQrPayload(activeQuery);
  const receiptKey = parsed.receiptNumber.toLowerCase();
  const matchedTx = receiptKey
    ? transactions.find((tx) => tx.receiptNumber.trim().toLowerCase() === receiptKey) ?? null
    : null;

  const handleVerifyManual = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    setScannedRaw(cleaned);
    stopCamera();
  };

  return (
    <div
      className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3.5 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-amber-400/15 text-indigo-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-950 dark:text-white truncate">
                {t(lang, 'qrModalTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(lang, 'qrModalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={t(lang, 'close')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        {!scannedRaw && (
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {cameraActive ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-44 h-44 rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
              </div>
            ) : (
              <div className="p-4 text-center space-y-2 text-slate-300">
                <Camera className="w-8 h-8 mx-auto text-amber-400" />
                <p className="text-xs font-medium">
                  {cameraError || t(lang, 'qrModalSubtitle')}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Verification Result */}
        {activeQuery && (
          <div className="space-y-2.5">
            {matchedTx ? (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'qrMatchFound')}</span>
                </div>
                <div className="text-xs space-y-1 text-slate-800 dark:text-slate-200">
                  <p className="font-mono font-bold text-sm">
                    {matchedTx.receiptNumber} · {matchedTx.clientName}
                  </p>
                  <p className="font-mono tabular-nums">
                    {formatGrams(matchedTx.grossWeightGrams)} ·{' '}
                    {(matchedTx.carat ?? (matchedTx.purityThousandths / 1000) * 24).toFixed(1)}K ·{' '}
                    <strong className="text-emerald-800 dark:text-emerald-300">
                      {formatXof(matchedTx.totalXof)}
                    </strong>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {new Date(matchedTx.txDate).toLocaleString('fr-FR')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTransaction(matchedTx);
                    stopCamera();
                    onClose();
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  {t(lang, 'qrOpenDetailBtn')}
                </button>
              </div>
            ) : parsed.isValidFormat ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-xs sm:text-sm">
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'qrNotFoundLocally')}</span>
                </div>
                <div className="text-xs font-mono space-y-0.5 text-slate-800 dark:text-slate-200">
                  <p className="font-bold">
                    {parsed.receiptNumber}
                    {parsed.txType ? ` · ${parsed.txType}` : ''}
                  </p>
                  <p>
                    {[parsed.grossWeight, parsed.carat, parsed.total].filter(Boolean).join(' · ')}
                  </p>
                  {(parsed.date || parsed.shopName) && (
                    <p className="text-slate-500 dark:text-slate-400 font-sans">
                      {[parsed.date, parsed.shopName].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-400">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'qrInvalidCode')}</span>
              </div>
            )}
          </div>
        )}

        {/* Manual Paste / Entry Fallback */}
        <form onSubmit={handleVerifyManual} className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={t(lang, 'qrPastePlaceholder')}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {t(lang, 'qrVerifyBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
