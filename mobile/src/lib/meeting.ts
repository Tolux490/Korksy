/** Nazwa programu do lekcji online z adresu (na przycisku "Dołącz do lekcji (Zoom)"); Jitsi to domyślny pokój, bez dopisku. */
export function meetingLabel(url: string): string {
  const host = url.replace(/^https:\/\//, '').split(/[/?#]/)[0];
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (is('zoom.us')) return 'Dołącz do lekcji (Zoom)';
  if (is('meet.google.com')) return 'Dołącz do lekcji (Google Meet)';
  if (is('teams.microsoft.com') || is('teams.live.com')) return 'Dołącz do lekcji (Teams)';
  if (is('whereby.com')) return 'Dołącz do lekcji (Whereby)';
  return 'Dołącz do lekcji';
}
