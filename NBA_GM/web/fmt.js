'use strict';
/* 글자 다듬기(엔진·화면 공용, 2026-12-15 엔진·화면 분리). 엔진도 소식·기사 문구를 만들 때 쓰므로 화면 파일이 아니라 엔진 묶음에 들어간다.
   순수 함수만 둔다: 상태를 읽거나 바꾸지 않는다(posKo는 선수의 포지션 글자만 읽는다). */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mon = x => '$' + x.toFixed(1) + 'M';
const posKo = p => posP(p);
