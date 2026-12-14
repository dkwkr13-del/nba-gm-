import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, FolderOpen, Maximize2, Play, ShieldCheck, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { decodeScenario, type Scene } from '../engine/scenario';
import { FontNotice } from './FontNotice';
import './tourStart.css';

const sections = [
  [0, '전체'],
  [8, '유망주'],
  [9, '뉴스·언론'],
  [10, '경력'],
  [11, '계약·경기'],
] as const;
const phase = (scene: Scene) => Number(scene.key.split('-')[0]);
const code = (n: number) => String(n).padStart(2, '0');
const catalog = JSON.parse(document.getElementById('tour-list')?.textContent || '[]') as Scene[];

// 주소는 목록에 있는 장면만 가리킨다. 실제 저장 해제와 불러오기는 시작 버튼만 실행한다.
const initialScene = () => Math.max(0, catalog.findIndex((s) => location.hash === '#' + s.key));

export default function TourStart({ onOpenLoadModal }: { onOpenLoadModal: () => void }) {
  const [group, filter] = useState(0);
  const [selected, select] = useState(initialScene);
  const [busy, opening] = useState(false);
  const [error, fail] = useState('');
  const image = useRef<HTMLDialogElement>(null);
  const list = catalog.filter((s) => !group || phase(s) === group);
  const item = catalog[selected];
  const saves = useGameStore((s) => s.saveMetas.length);
  useEffect(() => {
    function followScene() {
      if (busy) return;
      filter(0);
      select(initialScene());
      fail('');
    }
    window.addEventListener('hashchange', followScene);
    return () => window.removeEventListener('hashchange', followScene);
  }, [busy]);
  function jump(entry: Scene) {
    if (!busy) {
      select(catalog.indexOf(entry));
      fail('');
      try {
        history.replaceState(history.state, '', '#' + entry.key);
      } catch {
        // 일부 로컬 파일 뷰어는 주소 변경을 막는다. 선택한 장면은 그대로 유지한다.
      }
    }
  }
  async function start() {
    if (busy) return;
    opening(true);
    fail('');
    try {
      const payload = document.getElementById('tour-' + item.key)?.textContent;
      if (!payload) throw new Error('장면을 찾을 수 없습니다.');
      const snapshot = await decodeScenario(item, payload);
      await useGameStore.getState().loadFromSlot({ snapshot, tab: item.tab, panel: item.panel });
      if (!useGameStore.getState().userTeamId) throw new Error('해당 백업을 복원하지 못했습니다.');
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch {
      opening(false);
      fail(
        typeof DecompressionStream === 'undefined'
          ? '압축 해제를 지원하는 최신 브라우저에서 열어주세요.'
          : '체험 자료를 열 수 없습니다. 파일을 다시 내려받거나 다른 장면을 선택하세요.'
      );
    }
  }
  if (!item)
    return <main className="tour-start">체험 자료가 없습니다. 내장 저장을 묶은 체험판을 열어주세요.</main>;
  return (
    <main className="tour-start" id="tour">
      <div className="tour-inner">
        <header className="tour-header">
          <div className="tour-name">
            <span className="tour-ball" aria-hidden="true">
              <span />
            </span>
            <span>
              NBA GM <b>통합판</b>
            </span>
            <span className="tour-sub">단장 체험</span>
          </div>
          <button
            id="btn-open-load-from-select"
            className="tour-load"
            onClick={onOpenLoadModal}
            disabled={busy}
          >
            <FolderOpen size={17} /> <span>체험 저장 불러오기</span> <b>{saves}</b>
          </button>
        </header>
        <div className="tour-intro">
          <div>
            <small>8–11단계　/　{catalog.length}개 장면</small>
            <h1>어느 순간부터 맡으시겠어요?</h1>
          </div>
          <p>
            <ShieldCheck size={17} aria-hidden />
            일반판과 저장 공간이 분리됩니다.
          </p>
        </div>
        <nav aria-label="단계별 장면 선택">
          {sections.map(([key, label]) => (
            <button
              key={key}
              data-stage={key}
              disabled={busy}
              aria-pressed={group === key}
              onClick={() => {
                filter(key);
                jump(catalog.find((x) => !key || phase(x) === key)!);
              }}
            >
              {key > 0 && <span>{code(key)}</span>}
              {label}
            </button>
          ))}
        </nav>
        <div className="tour-layout">
          <div className="tour-list" aria-label="체험할 장면">
            {list.map((v) => (
              <button
                key={v.key}
                data-scene={v.key}
                disabled={busy}
                aria-pressed={item === v}
                onClick={() => jump(v)}
              >
                <span>{code(catalog.indexOf(v) + 1)}</span>
                <strong>{v.title}</strong>
                <i>{v.team}</i>
                <ChevronRight size={15} aria-hidden />
              </button>
            ))}
          </div>
          <label className="tour-menu">
            장면
            <select
              value={item.key}
              disabled={busy}
              onChange={(e) => jump(catalog.find((v) => v.key === e.target.value)!)}
            >
              {list.map((v) => (
                <option key={v.key} value={v.key}>
                  {code(catalog.indexOf(v) + 1)}　{v.title} · {v.team}
                </option>
              ))}
            </select>
          </label>
          <article id="tour-detail" aria-busy={busy}>
            <div className="tour-meta">
              <b>{code(phase(item))}단계</b>
              <span>
                {item.team === 'BOS' ? '보스턴' : '오클라호마시티'} <strong>·</strong>{' '}
                <time>{item.date.replaceAll('-', '.')}</time>
              </span>
            </div>
            <div aria-live="polite">
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
            </div>
            <button
              className="tour-photo"
              aria-label="실제 게임 화면 크게 보기"
              onClick={() => image.current?.showModal()}
            >
              <img width="1120" height="660" src={item.image} alt={item.title + ' 실제 플레이 화면'} />
              <span>
                <Maximize2 size={14} /> 화면 확대
              </span>
            </button>
            <div className="tour-notes">
              {item.actions.map((line) => (
                <div key={line}>
                  <Check aria-hidden size={16} />
                  {line}
                </div>
              ))}
            </div>
            <footer>
              <span>
                장면 {code(selected + 1)} / {catalog.length}　·　
                {item.panel === 'archive' ? '50시즌 저장' : '실제 플레이 저장'}
              </span>
              <button id="tour-play" disabled={busy} onClick={start}>
                <Play size={16} fill="currentColor" />
                {busy ? '불러오는 중…' : '이 장면부터 플레이'}
                <ArrowRight size={16} />
              </button>
            </footer>
            {error && <p role="alert">{error}</p>}
          </article>
        </div>
        <p className="tour-help">
          다른 장면으로 이동하려면 게임 상단에서 ‘장면 선택’을 누르세요. 계속할 경력은 수동 슬롯에 보관하거나
          세이브에서 JSON으로 내보내세요. 새 장면을 진행하면 체험판의 자동 저장이 갱신됩니다.
        </p>
        <FontNotice />
        <dialog ref={image} aria-label={item.title + ' 실제 게임 화면'}>
          <header>
            <b>{item.title}</b>
            <button className="tour-close" aria-label="크게 보기 닫기" onClick={() => image.current?.close()}>
              <X size={19} />
            </button>
          </header>
          <img src={item.image} alt={item.title + ' 실제 플레이 화면'} />
        </dialog>
      </div>
    </main>
  );
}
