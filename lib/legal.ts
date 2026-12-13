import * as WebBrowser from 'expo-web-browser';

import { LEGAL_URLS, type LegalPage } from '@/constants/legal';
import { showAlertDialog } from '@/lib/alert-dialog';
import i18n from '@/lib/i18n';
import { k } from '@/locales/keys';

/**
 * Opens a legal page (#81) in the in-app browser (SFSafariViewController / Custom Tabs), so the
 * person stays in the app and closes it with Done. Closing it is not an error (the promise
 * resolves with a result); only a browser that fails to open rejects, and that says so.
 */
export function openLegalPage(page: LegalPage): void {
  WebBrowser.openBrowserAsync(LEGAL_URLS[page]).catch(() => {
    showAlertDialog(i18n.t(k.legal.openFailed), i18n.t(k.legal.openFailedMessage));
  });
}
