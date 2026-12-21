import { useEffect, useRef, useState } from 'react';

import type { Proof } from '@/hooks/use-proofs';
import { createPdfCacheSession, type PdfCacheSession } from '@/lib/pdf-cache';
import {
  buildPdfCacheFilename,
  getPdfCacheKey,
  isLocalPdfUri,
  resolvePdfProofUri,
} from '@/utils/pdf-cache';

export type PdfCacheEntry =
  | { status: 'loading' }
  | { status: 'ready'; uri: string }
  | { status: 'error' };

/**
 * Downloads remote PDF proofs into an isolated temporary session cache directory and returns
 * local `file://` URIs keyed by `getPdfCacheKey(proof.id, proof.url)`.
 * Local `file://` URIs pass straight through; in-flight downloads abort and cached files are
 * cleaned up when proofs change or the viewer unmounts.
 */
export function useProofPdfCache(proofs: Proof[] | undefined): Record<string, PdfCacheEntry> {
  const [entries, setEntries] = useState<Record<string, PdfCacheEntry>>({});
  const sessionRef = useRef<PdfCacheSession | null>(null);
  const mountedRef = useRef(true);
  const startedKeysRef = useRef<Set<string>>(new Set());
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const filenamesRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    mountedRef.current = true;
    const controllers = controllersRef.current;
    const filenames = filenamesRef.current;
    const startedKeys = startedKeysRef.current;

    return () => {
      mountedRef.current = false;
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
      filenames.clear();
      startedKeys.clear();
      sessionRef.current?.cleanup();
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    const session = (sessionRef.current ??= createPdfCacheSession());
    const pdfProofs = (proofs ?? []).filter((proof) => proof.mimeType === 'application/pdf');
    const activeKeys = new Set(pdfProofs.map((proof) => getPdfCacheKey(proof.id, proof.url)));

    let removedAny = false;
    for (const key of Array.from(startedKeysRef.current)) {
      if (activeKeys.has(key)) continue;
      removedAny = true;
      startedKeysRef.current.delete(key);
      const controller = controllersRef.current.get(key);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(key);
      }
      const filename = filenamesRef.current.get(key);
      if (filename) {
        session.remove(filename);
        filenamesRef.current.delete(key);
      }
    }

    if (removedAny) {
      setEntries((prev) => {
        const next: Record<string, PdfCacheEntry> = {};
        for (const [key, value] of Object.entries(prev)) {
          if (activeKeys.has(key)) {
            next[key] = value;
          }
        }
        return next;
      });
    }

    for (const proof of pdfProofs) {
      const key = getPdfCacheKey(proof.id, proof.url);
      if (startedKeysRef.current.has(key)) continue;
      startedKeysRef.current.add(key);

      if (isLocalPdfUri(proof.url)) {
        const localUri = proof.url.trim();
        setEntries((prev) => ({ ...prev, [key]: { status: 'ready', uri: localUri } }));
        continue;
      }

      const controller = new AbortController();
      controllersRef.current.set(key, controller);
      const filename = buildPdfCacheFilename(proof.id, proof.url);
      filenamesRef.current.set(key, filename);
      setEntries((prev) => ({ ...prev, [key]: { status: 'loading' } }));

      void resolvePdfProofUri(proof, session.downloader, controller.signal).then(
        (uri) => {
          if (controllersRef.current.get(key) === controller) {
            controllersRef.current.delete(key);
          }
          if (controller.signal.aborted || !mountedRef.current) {
            session.remove(filename);
            return;
          }
          setEntries((prev) => ({ ...prev, [key]: { status: 'ready', uri } }));
        },
        () => {
          if (controllersRef.current.get(key) === controller) {
            controllersRef.current.delete(key);
          }
          if (controller.signal.aborted || !mountedRef.current) {
            session.remove(filename);
            return;
          }
          setEntries((prev) => ({ ...prev, [key]: { status: 'error' } }));
        },
      );
    }
  }, [proofs]);

  return entries;
}
