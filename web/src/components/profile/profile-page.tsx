import { ExternalLinkIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';

import { FormMessage } from '@/components/auth/form-message';
import { LegalLink } from '@/components/legal/legal-link';
import { Page } from '@/components/page';
import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useLanguage } from '@/hooks/use-language';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { LEGAL_URLS } from '@/lib/legal';
import { copy } from '@/locales';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@/utils/language';
import { getInitials } from '@/utils/string';
import type { ThemePreference } from '@/utils/theme';

const t = copy.profile;

/** Each language is named in itself, so it stays findable whatever language is showing. */
const LANGUAGE_OPTIONS: SegmentedOption<Language>[] = LANGUAGES.map((value) => ({
  value,
  label: LANGUAGE_NAMES[value],
}));

/**
 * The account: avatar or initials, name, email and sign out. Read-only, like the profile card
 * on mobile's settings screen (mobile has no way to edit the name either). Below it, the
 * appearance and language settings, which belong to this browser rather than the account, and
 * the Terms of Use and Privacy Policy (#81).
 */
export function ProfilePage() {
  const profile = useProfile();
  const { preference, setPreference } = useTheme();
  const { language, setLanguage } = useLanguage();
  const themeOptions: SegmentedOption<ThemePreference>[] = [
    { value: 'system', label: t.themeSystem, icon: <MonitorIcon /> },
    { value: 'light', label: t.themeLight, icon: <SunIcon /> },
    { value: 'dark', label: t.themeDark, icon: <MoonIcon /> },
  ];

  return (
    <Page title={t.title}>
      <div className="flex max-w-md flex-col gap-4">
        {profile.error && (
          <FormMessage variant="error" title={t.loadFailed} message={profile.error.message} />
        )}

        <div className="flex items-center gap-4">
          <Avatar className="size-16">
            {profile.imageUrl && <AvatarImage src={profile.imageUrl} alt="" />}
            <AvatarFallback className="bg-primary-soft text-xl font-semibold text-foreground">
              {getInitials(profile.name || profile.email)}
            </AvatarFallback>
          </Avatar>
          {profile.isLoading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-44" />
            </div>
          ) : (
            <dl className="min-w-0">
              <dt className="sr-only">{t.name}</dt>
              <dd className="truncate text-base font-semibold">{profile.name || t.unknown}</dd>
              <dt className="sr-only">{t.email}</dt>
              <dd className="truncate text-muted-foreground">{profile.email || t.noEmail}</dd>
            </dl>
          )}
        </div>

        {profile.signOutError && (
          <FormMessage
            variant="error"
            title={t.signOutFailed}
            message={profile.signOutError.message}
          />
        )}

        <section aria-labelledby="appearance-heading" className="flex flex-col gap-2 border-t pt-4">
          <div>
            <h2 id="appearance-heading" className="font-medium">
              {t.appearance}
            </h2>
            <p className="text-muted-foreground">{t.appearanceHint}</p>
          </div>
          <SegmentedControl
            label={t.theme}
            options={themeOptions}
            value={preference}
            onChange={setPreference}
            className="self-start"
          />
        </section>

        <section aria-labelledby="language-heading" className="flex flex-col gap-2 border-t pt-4">
          <div>
            <h2 id="language-heading" className="font-medium">
              {t.language}
            </h2>
            <p className="text-muted-foreground">{t.languageHint}</p>
          </div>
          <SegmentedControl
            label={t.language}
            options={LANGUAGE_OPTIONS}
            value={language}
            onChange={setLanguage}
            className="self-start"
          />
        </section>

        {/* The legal pages (#81), in a new tab. */}
        <section aria-labelledby="legal-heading" className="flex flex-col gap-2 border-t pt-4">
          <h2 id="legal-heading" className="font-medium">
            {t.legal}
          </h2>
          <ul className="flex flex-col gap-1.5">
            <li>
              <LegalLink href={LEGAL_URLS.terms} className="inline-flex items-center gap-1.5">
                {copy.legal.terms}
                <ExternalLinkIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              </LegalLink>
            </li>
            <li>
              <LegalLink href={LEGAL_URLS.privacy} className="inline-flex items-center gap-1.5">
                {copy.legal.privacy}
                <ExternalLinkIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              </LegalLink>
            </li>
          </ul>
        </section>

        <div className="border-t pt-4">
          <Button variant="outline" onClick={profile.signOut} disabled={profile.isSigningOut}>
            <LogOutIcon />
            {profile.isSigningOut ? copy.common.pleaseWait : t.signOut}
          </Button>
        </div>
      </div>
    </Page>
  );
}
