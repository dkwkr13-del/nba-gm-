import barlow from '@fontsource/barlow-condensed/LICENSE?raw';
import inter from '@fontsource-variable/inter/LICENSE?raw';
import jetBrains from '@fontsource-variable/jetbrains-mono/LICENSE?raw';
import noto from '@fontsource-variable/noto-sans-kr/LICENSE?raw';

const fonts = [
  ['Noto Sans KR', noto],
  ['Inter', inter],
  ['Barlow Condensed', barlow],
  ['JetBrains Mono', jetBrains],
];
export function FontNotice() {
  return (
    <details className="font-notice">
      <summary>내장 글꼴 및 라이선스</summary>
      <p>
        Fontsource를 통해 제공되는 글꼴입니다. 원본 저작권 및 SIL Open Font License 1.1 전문을 확인할 수
        있습니다.
      </p>
      {fonts.map(([title, source]) => (
        <details key={title}>
          <summary>{title}</summary>
          <pre lang="en">{source}</pre>
        </details>
      ))}
    </details>
  );
}
