const logos = import.meta.glob<string>('../../../NBA_GM/web/logos/*.svg', {
  eager: true, query: '?url', import: 'default',
});

export function TeamLogo({ abbr }: { abbr: string }) {
  const src = logos['../../../NBA_GM/web/logos/' + abbr + '.svg'];
  return src ? <img src={src} width="36" height="36" alt={abbr} style={{ objectFit: 'contain' }} /> : <>{abbr}</>;
}
