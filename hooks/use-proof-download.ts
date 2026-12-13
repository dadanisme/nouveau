import { useState, useCallback } from 'react';
import * as Sharing from 'expo-sharing';

import { type Proof } from '@/hooks/use-proofs';
import { showAlertDialog } from '@/lib/alert-dialog';
import i18n from '@/lib/i18n';
import { k } from '@/locales/keys';
import { cleanupTempDownloads, downloadToTempFile, isSaveableImage } from '@/utils/file';
import { requestGallerySavePermission, saveImageFileToGallery } from '@/utils/gallery';

export function useProofDownload() {
  const [isSaving, setIsSaving] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const saveAllToPhotos = useCallback(async (proofs: Proof[]) => {
    const imageProofs = proofs.filter((p) => isSaveableImage(p.mimeType));
    if (imageProofs.length === 0) return;

    setIsSaving(true);
    try {
      // iOS asks for add-only access; Android 10+ needs no permission (MediaStore); Android 9 and
      // below asks for write access. No platform asks for read access: this only saves.
      const granted = await requestGallerySavePermission();
      if (!granted) {
        showAlertDialog(i18n.t(k.proofs.permissionDenied), i18n.t(k.proofs.permissionMessage));
        return;
      }

      for (const proof of imageProofs) {
        const file = await downloadToTempFile(proof.url, proof.filename);
        await saveImageFileToGallery(file.uri, proof.filename);
      }

      showAlertDialog(
        i18n.t(k.proofs.saved),
        imageProofs.length === 1
          ? i18n.t(k.proofs.savedOne)
          : i18n.t(k.proofs.savedMany, { count: imageProofs.length }),
      );
    } catch {
      showAlertDialog(i18n.t(k.proofs.saveFailed), i18n.t(k.proofs.saveFailedMessage));
    } finally {
      cleanupTempDownloads();
      setIsSaving(false);
    }
  }, []);

  const share = useCallback(async (proofs: Proof[]) => {
    if (proofs.length === 0) return;

    setIsSharing(true);
    try {
      const proof = proofs[0];
      const file = await downloadToTempFile(proof.url, proof.filename);
      await Sharing.shareAsync(file.uri, { mimeType: proof.mimeType });
    } catch {
      showAlertDialog(i18n.t(k.proofs.shareFailed), i18n.t(k.proofs.shareFailedMessage));
    } finally {
      cleanupTempDownloads();
      setIsSharing(false);
    }
  }, []);

  return {
    isSaving,
    isSharing,
    saveAllToPhotos,
    share,
  };
}
