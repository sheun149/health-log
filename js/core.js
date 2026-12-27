/* =========================================================
   바디체크 (v8) — core: 상수 · 유틸 · 사전 · 저장소 · 샘플
   (v1 기록 100% 호환 · 체중·인바디 / 수면 / 건강검진 추가)
   ========================================================= */
window.HL = window.HL || {};
(function (HL) {
  'use strict';

  /* ---------------- 상수 ---------------- */
  HL.CAT = {
    exercise: { key: 'exercise', label: '운동',     short: '운동',     color: '#F4879F', tint: '#FDECF0', deep: '#B4436A' },
    /* v28 — 기존 증상·컨디션을 둘로 나눈다. 증상은 기존 주황 계열 그대로, 컨디션은 겹치지 않는 시안/청록 */
    symptom:  { key: 'symptom',  label: '증상',     short: '증상',     color: '#F09A5C', tint: '#FEF1E7', deep: '#A9531F' },
    condition: { key: 'condition', label: '컨디션',  short: '컨디션',   color: '#0891B2', tint: '#E0F5FA', deep: '#0E6B84' },
    food:     { key: 'food',     label: '간식·야식', short: '간식',     color: '#E8BE4E', tint: '#FDF6E2', deep: '#8A680C' },
    caffeine: { key: 'caffeine', label: '카페인',   short: '카페인',   color: '#9E8EE0', tint: '#F1EEFC', deep: '#5A4796' },
    med:      { key: 'med',      label: '약·영양제', short: '약',      color: '#4FC3A8', tint: '#E6F7F1', deep: '#147A65' },
    hospital: { key: 'hospital', label: '병원',     short: '병원',     color: '#6BA3E4', tint: '#EAF2FD', deep: '#2A63A6' },
    bp:       { key: 'bp',       label: '혈압',     short: '혈압',     color: '#E2675F', tint: '#FCE3E1', deep: '#A5372F' },
    weight:   { key: 'weight',   label: '체중·인바디', short: '체중',   color: '#5B5FD6', tint: '#E9E9FC', deep: '#383C9B' },
    sleep:    { key: 'sleep',    label: '수면',     short: '수면',     color: '#4F5D85', tint: '#E7EAF3', deep: '#2E3853' },
    /* v25 — 사전에 없는 말도 버리지 않고 남기는 일반 메모 줄(물 · 차 · 산책 다녀옴 같은 생활 기록) */
    memo:     { key: 'memo',     label: '메모',     short: '메모',     color: '#8A8794', tint: '#EFEEF2', deep: '#54515C' },
    /* v21 — 생리는 기록(생리 시작·끝)으로만 생기는 줄. 달력 필터·범례 목록에는 따로 넣지 않는다 */
    period:   { key: 'period',   label: '생리',     short: '생리',     color: '#E996B0', tint: '#FCE4EC', deep: '#A94A68' }
  };
  /* v28 — 수현님이 지정한 순서: 수면 → 병원 → 컨디션 → 증상 → 운동 → 간식 → 카페인 → 체중 → 혈압
     (약·메모는 카페인 뒤·체중 앞에 두어 지정된 9개 끼리의 상대 순서를 지킨다) */
  HL.SPEC_ORDER = ['sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'weight', 'bp'];
  HL.ORDER = ['sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'med', 'memo', 'weight', 'bp'];
  HL.BAND_ORDER = ['sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'med', 'memo', 'weight', 'bp'];   /* v28 — 달력 띠 순서 */
  HL.COND_LEVELS = [
    { label: '최상', score: 5 },
    { label: '좋음', score: 4 },
    { label: '보통', score: 3 },
    { label: '저조', score: 2 },
    { label: '나쁨', score: 1 }
  ];
  HL.COND_SCORE = { '최상': 5, '좋음': 4, '보통': 3, '저조': 2, '나쁨': 1 };
  /* v43 — '식사' → '간식' 교체. 예전 기록의 '식사' 종류는 마이그레이션(HL.migrate)에서 '야식'으로 옮긴다 */
  HL.FOOD_KINDS = ['간식', '외식', '야식'];
  HL.LEGACY_FOOD_KINDS = { '식사': '야식' };
  HL.DOW = ['일', '월', '화', '수', '목', '금', '토'];
  HL.INTENSITY = ['약함', '보통', '심함'];
  HL.SLEEP_QUALITY = ['좋음', '보통', '설침'];
  HL.SLEEP_SHORT_H = 6;      // '전날 수면 6시간 미만' 기준
  HL.CAT_ICON = {
    exercise: 'M6 14l3-4 3 3 4-6', symptom: 'M12 5v9M8.5 8.5h7', condition: 'M12 4.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM5.5 20a6.5 6.5 0 0113 0',
    food: 'M7 4v6a2 2 0 004 0V4M9 10v10', caffeine: 'M5 8h11v4a4 4 0 01-4 4H9a4 4 0 01-4-4V8zm11 1h2a2.5 2.5 0 010 5h-2',
    med: 'M7 12h10M12 7v10', hospital: 'M12 6v8M8 10h8',
    weight: 'M5 18h14M8 18l1.6-9h4.8L16 18M9.6 12h4.8', sleep: 'M20 14.5A8 8 0 019.5 4a8.4 8.4 0 105.5 12.5',
    memo: 'M7 5h10M7 10h10M7 15h6'
  };

  /* ---------------- 유틸 ---------------- */
  const pad = n => String(n).padStart(2, '0');
  HL.pad = pad;
  HL.$ = (sel, root) => (root || document).querySelector(sel);
  HL.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  HL.toKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  HL.toDate = k => { const p = String(k).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  HL.addDays = (k, n) => { const d = HL.toDate(k); d.setDate(d.getDate() + n); return HL.toKey(d); };
  HL.md = k => { const d = HL.toDate(k); return (d.getMonth() + 1) + '/' + d.getDate(); };
  HL.mdTime = (k, t) => HL.md(k) + ' ' + (t || '');
  HL.diffDays = (a, b) => Math.round((HL.toDate(b) - HL.toDate(a)) / 86400000);
  HL.today = () => HL.toKey(new Date());
  HL.nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  HL.fmtLong = k => { const d = HL.toDate(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + HL.DOW[d.getDay()] + '요일'; };
  HL.dowShort = k => HL.DOW[HL.toDate(k).getDay()];
  HL.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  HL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  HL.uid = (() => { let n = 0; return p => (p || 'e') + Date.now().toString(36) + (++n).toString(36); })();

  HL.allDatesBetween = (a, b) => {
    const out = []; let k = a, g = 0;
    while (k <= b && g++ < 800) { out.push(k); k = HL.addDays(k, 1); }
    return out;
  };
  HL.monthDates = mk => {
    const y = +mk.split('-')[0], m = +mk.split('-')[1];
    const last = new Date(y, m, 0).getDate(), out = [];
    for (let i = 1; i <= last; i++) out.push(y + '-' + pad(m) + '-' + pad(i));
    return out;
  };
  HL.monthLabel = mk => { const p = mk.split('-'); return +p[0] + '년 ' + (+p[1]) + '월'; };

  /* ---------------- 사전 ---------------- */
  /* 한 줄 입력에서 알아듣는 말들. name은 저장될 정식 이름. */
  HL.DICT = [
    /* 운동 */
    { cat: 'exercise', words: ['산전필테', '산전 필테', '필테'], name: '산전필테', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['순환운동', '순환 운동', '순환'], name: '순환운동', tags: ['운동', '유산소'] },
    { cat: 'exercise', words: ['산책', '걷기', '걸었'], name: '산책', tags: ['운동', '야외'] },
    { cat: 'exercise', words: ['필라테스'], name: '필라테스', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['요가'], name: '요가', tags: ['운동'] },
    { cat: 'exercise', words: ['스트레칭', '스트레치'], name: '스트레칭', tags: ['운동'] },
    { cat: 'exercise', words: ['수영'], name: '수영', tags: ['운동', '유산소'] },
    { cat: 'exercise', words: ['홈트', '홈 트', '홈트레이닝'], name: '홈트', tags: ['운동', '홈트'] },
    { cat: 'exercise', words: ['러닝', '달리기', '런닝'], name: '러닝', tags: ['운동', '유산소'] },
    /* v26 — 뱃살·엉덩이 운동처럼 부위를 붙여 부르는 운동 (공백 유무 모두) */
    { cat: 'exercise', words: ['뱃살운동', '뱃살 운동', '뱃살', '복부운동', '복부 운동', '복근운동', '복근 운동'], name: '뱃살운동', tags: ['운동', '복부'] },
    { cat: 'exercise', words: ['엉덩이운동', '엉덩이 운동', '힙운동', '힙 운동', '힙업', '브리지', '둔근운동', '둔근 운동'], name: '엉덩이운동', tags: ['운동', '힙'] },
    /* v22 — 무게를 붙여 말하는 근력 운동 ("스쿼트 60kg"은 체중이 아니라 운동) */
    { cat: 'exercise', words: ['스쿼트'], name: '스쿼트', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['벤치프레스', '벤치 프레스', '벤치'], name: '벤치프레스', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['데드리프트', '데드 리프트'], name: '데드리프트', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['런지'], name: '런지', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['플랭크'], name: '플랭크', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['푸시업', '팔굽혀펴기', '푸쉬업'], name: '푸시업', tags: ['운동', '근력'] },

    /* 증상 · 컨디션 */
    /* v35 — '기상 후 콧물'은 수면 기록 유무와 상관없이 일반 '콧물'과 별도 증상으로 남긴다 */
    { cat: 'symptom', words: ['기상 후 콧물', '기상후 콧물', '기상후콧물', '기상 직후 콧물', '기상직후 콧물', '기상직후콧물',
      '일어나자마자 콧물', '일어나자마자콧물', '아침 콧물', '아침콧물'], name: '기상 후 콧물', tags: ['콧물', '비염', '기상'] },
    { cat: 'symptom', words: ['눈 가려움', '눈가려움', '눈 간지', '눈이 간지', '눈 간지러', '눈시림', '눈 시림', '눈이 시', '눈 붓'], name: '눈 가려움', tags: ['눈가려움', '알레르기'] },
    { cat: 'symptom', words: ['코막힘', '코 막힘', '코가 막', '코막혀', '코 막혀', '코가 막혀', '코 답답'], name: '코막힘', tags: ['코막힘', '비염'] },
    { cat: 'symptom', words: ['재채기'], name: '재채기', tags: ['재채기', '비염'] },
    { cat: 'symptom', words: ['콧물', '코 훌쩍', '물콧물'], name: '콧물', tags: ['콧물', '비염'] },
    { cat: 'symptom', words: ['기침'], name: '기침', tags: ['기침', '비염'] },
    { cat: 'symptom', words: ['가래'], name: '가래', tags: ['가래', '비염'] },
    { cat: 'symptom', words: ['불면', '잠이 안', '잠 안', '잠을 못', '잠못', '뒤척', '자다 깨', '잠 깨', '잠깨', '자주 깨', '자꾸 깨', '자다가 깨', '자다 깸', '못 자다', '못 자', '못잤', '못 잤', '한참 못', '잠귀', '설쳤', '설쳐', '새벽에 깼', '잠이 얕'], name: '불면', tags: ['불면', '수면'] },
    { cat: 'symptom', words: ['어깨 담', '어깨담', '어깨 뭉', '어깨뭉', '어깨가 뭉', '어깨 결', '어깨결', '어깨가 결', '어깨 뻐근', '어깨뻐근', '어깨가 뻐근', '어깨 아프', '어깨아프', '어깨가 아프',
      '담 결', '담결', '목 담', '목담', '목 뻐근', '목뻐근', '목이 뻐근', '뒷목 뻐근', '뒷목뻐근', '뒷목',
      '목 결', '목결', '목이 결', '목 결리', '목이 결리', '목 아프', '목아프', '목이 아프', '승모근'],
      name: '어깨 담', tags: ['어깨담', '근육'] },
    { cat: 'symptom', words: ['두통', '머리 아', '머리아', '머리 아프', '머리아프', '머리 지끈', '머리지끈', '머리 깨질', '머리 욱신', '편두통'], name: '두통', tags: ['두통'] },
    { cat: 'symptom', words: ['허리 통증', '허리통증', '허리 아프', '허리아프', '허리가 아프', '허리 결림', '허리결림', '허리 결려', '허리가 결려', '허리 시큰', '허리시큰', '허리 뻐근', '허리뻐근', '요통', '디스크'], name: '허리 통증', tags: ['허리', '근육'] },
    { cat: 'symptom', words: ['유독 피로', '유독 피곤', '유독피로', '피로', '피곤', '기력', '무기력', '힘이 없', '기운이 없', '지침', '지친', '녹초', '몸살', '몸이 무거'], name: '유독 피로', tags: ['피로', '기력'] },
    /* v38 — '낮잠'은 증상(졸림)이 아니라 수면(낮잠) 기록으로 따로 파싱한다 (parse.js napOf) */
    { cat: 'symptom', words: ['종일 졸', '종일졸', '하루 종일 졸', '너무 졸', '계속 졸', '자꾸 졸', '졸림', '졸려', '졸음', '잠이 쏟아'], name: '졸림', tags: ['졸림', '과다수면'] },
    { cat: 'symptom', words: ['어지럼', '어지러', '현기증'], name: '어지럼', tags: ['어지럼'] },
    { cat: 'symptom', words: ['소화', '더부룩', '속쓰림', '속 쓰림', '속 쓰', '속쓰', '속 아', '속이 아', '체한', '체했', '체하', '배 아', '배아', '배 아프', '배아프', '설사', '변비'], name: '소화불편', tags: ['소화'] },

    /* v28 — 컨디션 5단계(최상 · 좋음 · 보통 · 저조 · 나쁨) — 증상과 다른 카테고리(시안/청록) */
    { cat: 'condition', words: ['컨디션 최상', '컨디션최상', '컨디션 아주 좋', '컨디션아주좋', '컨디션 완전 좋', '컨디션완전좋', '몸 상태 최상', '몸상태 최상', '몸이 최상'],
      name: '최상', tags: ['컨디션', '최상'] },
    { cat: 'condition', words: ['컨디션 좋음', '컨디션좋음', '컨디션 좋', '컨디션좋', '컨디션 괜찮', '컨디션괜찮', '컨디션 회복', '컨디션회복', '컨디션 좋아지', '컨디션좋아지',
      '몸 상태 좋', '몸상태 좋', '몸이 좋아', '몸이 좋음'],
      name: '좋음', tags: ['컨디션', '좋음'] },
    { cat: 'condition', words: ['컨디션 보통', '컨디션보통', '컨디션 그저 그', '컨디션그저', '몸 상태 보통', '몸상태 보통', '몸이 보통'],
      name: '보통', tags: ['컨디션', '보통'] },
    { cat: 'condition', words: ['컨디션 저조', '컨디션저조', '컨디션 안 좋', '컨디션안좋', '컨디션 안좋', '컨디션 별로', '컨디션별로', '컨디션 저하', '컨디션저하',
      '몸 상태 안 좋', '몸상태 안 좋', '몸상태안좋', '몸이 안 좋', '몸 안 좋'],
      name: '저조', tags: ['컨디션', '저조'] },
    { cat: 'condition', words: ['컨디션 나쁨', '컨디션나쁨', '컨디션 최악', '컨디션최악', '컨디션 엉망', '컨디션엉망', '컨디션 너무 안 좋', '컨디션 아주 나쁨', '몸 상태 최악', '몸이 너무 안 좋'],
      name: '나쁨', tags: ['컨디션', '나쁨'] },

    /* v25 — 흔한 피부·전신 증상 */
    { cat: 'symptom', words: ['피부 가려움', '피부가려움', '피부 가려', '피부가 가려', '피부가려', '피부 가렵', '피부가렵', '몸이 가려', '몸 가려', '몸가려', '온몸이 가려', '가려움', '가려운', '가렵', '간지러움', '간지러', '간지럽'], name: '피부 가려움', tags: ['피부', '가려움'] },
    { cat: 'symptom', words: ['두드러기', '두드러', '발진', '뾰루지', '수포'], name: '두드러기', tags: ['피부', '두드러기'] },
    { cat: 'symptom', words: ['부종', '붓기', '붓는', '부었', '부어', '부음', '붓'], name: '부종', tags: ['부종', '붓기'] },
    { cat: 'symptom', words: ['손목 뻐근', '손목뻐근', '손목 아프', '손목아프', '손목이 아프', '손목 통증', '손목통증', '손목 시', '손목시', '손목 저리', '손목저리', '손목 결리', '손목결리'],
      name: '손목 통증', tags: ['손목', '근육'] },
    { cat: 'symptom', words: ['발목 뻐근', '발목뻐근', '발목 아프', '발목아프', '발목 통증', '발목통증', '발목 시', '발목시', '발목 저리', '발목저리'],
      name: '발목 통증', tags: ['발목', '근육'] },

    /* 체중 · 인바디 */
    { cat: 'weight', words: ['체중', '몸무게', '인바디', '체지방률', '체지방량', '골격근', '내장지방'], name: '체중', tags: ['체중', '인바디'] },

    /* 수면 (시간이 함께 적힌 경우는 parse.js가 먼저 처리) */
    { cat: 'sleep', words: ['수면', '숙면', '설침'], name: '수면', tags: ['수면'] },

    /* 간식 · 야식 */
    { cat: 'food', words: ['떡볶이', '떡볶'], name: '떡볶이', tags: ['야식', '밀가루', '매운맛'] },
    { cat: 'food', words: ['곱창'], name: '곱창', tags: ['야식', '기름진'] },
    { cat: 'food', words: ['차이나', '짜장', '짬뽕', '중국집'], name: '차이나', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['치킨'], name: '치킨', tags: ['야식', '튀김'] },
    { cat: 'food', words: ['라면'], name: '라면', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['빵', '케이크', '과자'], name: '빵', tags: ['야식', '밀가루', '당'] },
    /* v35 — 햄버거·피자도 원래 음식 이름 그대로 남긴다(패스트푸드로 뭉개지 않는다) */
    { cat: 'food', words: ['햄버거'], name: '햄버거', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['피자'], name: '피자', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['패스트푸드'], name: '패스트푸드', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['야식'], name: '야식', tags: ['야식'] },
    { cat: 'food', words: ['외식'], name: '외식', tags: ['외식'] },
    /* v43 — 간식·야식 안의 종류(간식 · 외식 · 야식)는 여러 개 고를 수 있는 태그.
       '식사'는 더 이상 종류 말이 아니라 새 입력에서는 받지 않는다(기존 기록은 마이그레이션에서 '야식'으로) */
    { cat: 'food', words: ['간식', '군것질'], name: '간식', tags: ['간식'] },

    /* 카페인 */
    { cat: 'caffeine', words: ['디카페인 라떼', '디카페인라떼', '디카페인'], name: '디카페인 라떼', tags: ['카페인', '디카페인', '1잔'] },
    { cat: 'caffeine', words: ['아메리카노', '아아', '커피', '라떼', '카페인', '카페 '], name: '아메리카노', tags: ['카페인', '1잔'] },
    { cat: 'caffeine', words: ['녹차'], name: '녹차', tags: ['카페인', '1잔'] },
    { cat: 'caffeine', words: ['홍차'], name: '홍차', tags: ['카페인', '1잔'] },

    /* 약 */
    { cat: 'med', words: ['소청룡탕'], name: '소청룡탕', tags: ['한약'] },
    { cat: 'med', words: ['쌍화탕'], name: '쌍화탕', tags: ['한약'] },
    { cat: 'med', words: ['비타민'], name: '비타민', tags: ['영양제'] },
    { cat: 'med', words: ['약 먹', '약먹', '복용', '약을 먹'], name: '약', tags: ['약'] },

    /* 병원 */
    { cat: 'hospital', words: ['한의원'], name: '한의원', tags: ['병원', '한약'] },
    { cat: 'hospital', words: ['이비인후과'], name: '이비인후과', tags: ['병원', '비염'] },
    { cat: 'hospital', words: ['산부인과'], name: '산부인과', tags: ['병원'] },
    { cat: 'hospital', words: ['내과'], name: '내과', tags: ['병원'] },
    { cat: 'hospital', words: ['소아과'], name: '소아과', tags: ['병원'] },
    { cat: 'hospital', words: ['정형외과'], name: '정형외과', tags: ['병원'] },   /* v29 — 방문 이유 예시(정형외과 목 찝힘) */
    { cat: 'hospital', words: ['병원', '진료', '검진'], name: '병원', tags: ['병원'] }
  ];

  HL.SYMPTOM_PRESET = ['콧물', '코막힘', '기상 후 콧물', '허리 통증', '눈 가려움', '유독 피로', '졸림', '불면', '어깨 담', '두통', '소화불편', '어지럼'];
  HL.EXERCISE_PRESET = ['순환운동', '뱃살운동', '엉덩이운동', '산전필테', '산책', '필라테스', '스트레칭'];
  HL.FOOD_PRESET = ['떡볶이', '곱창', '차이나', '치킨', '라면', '빵', '햄버거', '피자', '야식', '외식'];
  HL.CAFFEINE_PRESET = ['아메리카노', '디카페인 라떼', '녹차'];
  HL.MED_PRESET = ['소청룡탕', '쌍화탕', '약'];
  HL.HOSPITAL_PRESET = ['한의원', '이비인후과', '산부인과', '내과', '병원'];
  /* v29 — 병원 '방문 이유' 기본 칩 (실제로 기록한 이유가 더 자주 쓰는 순으로 앞에 온다) */
  HL.REASON_PRESET = ['목 찝힘', '목 이물감', '알레르기 비염', '어깨 결림', '허리 통증'];
  HL.WEIGHT_PRESET = ['체중', '인바디'];
  HL.SLEEP_PRESET = ['수면'];

  /* ---------------- v26 — 내가 쓴 말을 배운다 ----------------
     시트에서 '엉덩이 운동'을 운동으로 저장하면 그 말은 '운동'으로 기억해 두고,
     다음 한 줄 기록부터 사전에 없어도 운동으로 알아듣는다.
     같은 말은 공백을 지운 열쇠(엉덩이운동)로 묶어 '엉덩이 운동'도 '엉덩이운동'도 같은 말로 본다. */
  HL.LEARN_CATS = ['exercise', 'symptom', 'memo', 'food', 'caffeine', 'med', 'hospital'];
  HL.FIXED_CAT = ['bp', 'weight', 'sleep', 'period', 'condition'];

  /* ---------------- v28 — 컨디션 5단계 도우미 ----------------
     저장은 속으로 condScore 1~5(최상 5 · 좋음 4 · 보통 3 · 저조 2 · 나쁨 1)를 함께 남긴다. */
  HL.condLevelFromName = function (name) {
    const s = String(name || '');
    if (/최상/.test(s)) return '최상';
    if (/최악|엉망|나쁨/.test(s)) return '나쁨';
    if (/저조|안\s*좋|안좋|별로|저하/.test(s)) return '저조';
    if (/보통|그저/.test(s)) return '보통';
    if (/회복|좋아지|괜찮|좋/.test(s)) return '좋음';
    return '보통';
  };
  HL.condOf = function (e) {
    if (!e || e.cat !== 'condition') return null;
    if (e.cond && HL.COND_SCORE[e.cond] != null) return e.cond;
    if (e.condScore != null) {
      const hit = HL.COND_LEVELS.filter(l => l.score === +e.condScore)[0];
      if (hit) return hit.label;
    }
    if (e.name && HL.COND_SCORE[e.name] != null) return e.name;
    return HL.condLevelFromName(e.name);
  };
  HL.condScoreOf = function (e) {
    const lv = HL.condOf(e);
    return lv ? HL.COND_SCORE[lv] : null;
  };
  HL.condDayEntry = function (date) {
    const list = (HL.state && HL.state.entries || []).filter(e => e && e.cat === 'condition' && e.date === date)
      .sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0);
    return list.slice(-1)[0] || null;
  };

  /* ---------------- v28 — 간식·야식 안의 종류(간식 · 외식 · 야식) ----------------
     새 기록은 foodTags를 저장하고, 예전 기록은 detail·tags에서 읽어 온다.
     v43 — 옛 종류 말 '식사'는 '야식'으로 본다. */
  HL.normFoodKind = function (t) {
    const s = String(t == null ? '' : t).trim();
    if (HL.FOOD_KINDS.indexOf(s) !== -1) return s;
    return HL.LEGACY_FOOD_KINDS[s] || '';
  };
  HL.foodTagsOf = function (e) {
    if (!e || e.cat !== 'food') return [];
    if (Array.isArray(e.foodTags)) {
      const picked = HL.sortFoodKinds(e.foodTags);
      if (picked.length) return picked;
    }
    const out = [];
    const d = String(e.detail || '');
    if (d.indexOf('간식') !== -1) out.push('간식');
    if (d.indexOf('외식') !== -1) out.push('외식');
    if (d.indexOf('야식') !== -1) out.push('야식');
    if (d.indexOf('식사') !== -1) out.push('야식');   /* v43 — 옛 기록의 '식사'는 '야식' */
    if (!out.length && Array.isArray(e.tags)) {
      /* 종류 칩이 아니라 카테고리 라벨('간식·야식')은 종류로 보지 않는다 */
      e.tags.forEach(t => { const k = HL.normFoodKind(t); if (k) out.push(k); });
    }
    return HL.sortFoodKinds(out);
  };
  HL.foodKindsFromText = function (text) {
    const t = String(text || '');
    const out = [];
    if (/외식/.test(t)) out.push('외식');
    if (/간식|군것질/.test(t)) out.push('간식');
    if (/야식|밤|자기 전|늦게/.test(t)) out.push('야식');
    if (!out.length) out.push('간식');
    return HL.sortFoodKinds(out);
  };
  /* v35 — 간식 종류 태그를 늘 같은 순서(간식 · 외식 · 야식)로, 중복은 한 번만
     v43 — 옛 '식사'는 '야식'으로 옮겨 담는다 */
  HL.sortFoodKinds = function (list) {
    const seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(t => {
      const k = HL.normFoodKind(t);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(k);
    });
    out.sort((a, b) => HL.FOOD_KINDS.indexOf(a) - HL.FOOD_KINDS.indexOf(b));
    return out;
  };
  /* v35 — 간식 표시는 「태그 · 음식 이름」 순서: '외식 · 햄버거', '야식 · 떡볶이'
     (달력 띠·하루 카드 칩 모두 이 글자를 쓴다. 음식 이름이 곧 태그인 경우는 한 번만) */
  HL.foodLabel = function (e) {
    if (!e || e.cat !== 'food') return '';
    const name = String(e.name || '').trim();
    const tags = HL.sortFoodKinds(HL.foodTagsOf(e));
    const isKindName = HL.FOOD_KINDS.indexOf(name) !== -1;
    const rest = tags.filter(t => t !== name);
    if (isKindName) {
      const out = [name].concat(rest);
      return out.join(' · ');
    }
    const out = rest.concat(name ? [name] : []);
    return out.join(' · ') || name || '간식';
  };

  /* ---------------- v29 — 병원 '방문 이유'(reasons) 도우미 -------------
     병원 기록에 e.reasons: string[] 로 남긴다(예: ["목 찝힘", "등근육 부족"]).
     예전 기록처럼 reasons가 없어도 오류 없이 빈 배열을 돌려준다(하위 호환).
     같은 말은 공백을 지운 열쇠(learnKey)로 묶어 '목 찝힘'·'목찝힘'을 같은 이유로 본다. */
  HL.REASON_MAX = 12;
  HL.normReasons = function (list) {
    const out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(r => {
      if (r == null) return;
      const s = String(r).replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!s) return;
      const k = HL.learnKey(s);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(s);
    });
    return out.slice(0, HL.REASON_MAX);
  };
  HL.reasonsOf = function (e) {
    if (!e || e.cat !== 'hospital' || !Array.isArray(e.reasons)) return [];
    return HL.normReasons(e.reasons);
  };
  /* 내가 기록한 방문 이유별 횟수·최근 날짜 */
  HL.reasonCounts = function () {
    const map = {};
    (HL.state.entries || []).forEach(e => {
      if (!e || e.cat !== 'hospital') return;
      HL.reasonsOf(e).forEach(r => {
        const k = HL.learnKey(r);
        if (!k) return;
        if (!map[k]) map[k] = { key: k, name: r, n: 0, last: '' };
        map[k].n++;
        const d = String(e.date || '') + (e.time || '');
        if (d > map[k].last) map[k].last = d;
      });
    });
    return map;
  };
  /* 자주 쓰는 방문 이유 칩 순서 — 내가 기록한 이유를 횟수 내림차순(같으면 최근 순), 그 뒤에 기본 이유 */
  HL.reasonPresetOrder = function () {
    const m = HL.reasonCounts();
    const used = Object.keys(m).map(k => m[k])
      .sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))
      .map(it => it.name);
    const seen = {}, out = [];
    used.concat(HL.REASON_PRESET || []).forEach(n => {
      const k = HL.learnKey(n);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(n);
    });
    return out;
  };

  HL.learnKey = function (name) {
    return String(name == null ? '' : name).toLowerCase()
      .replace(/[\s\u00a0]+/g, '')
      .replace(/[.,·、~\-_/()\[\]'"`]/g, '');
  };
  HL.learnedMap = function () {
    if (!HL.state) return {};
    if (!HL.state.learned || typeof HL.state.learned !== 'object' || Array.isArray(HL.state.learned)) HL.state.learned = {};
    return HL.state.learned;
  };
  /* 이 말을 이 카테고리로 기억한다 */
  HL.learnWord = function (name, cat) {
    if (HL.LEARN_CATS.indexOf(cat) === -1) return false;
    const nm = String(name == null ? '' : name).trim().slice(0, 40);
    const key = HL.learnKey(nm);
    if (!key || key.length < 2) return false;
    const m = HL.learnedMap();
    const prev = m[key];
    m[key] = { name: nm, cat: cat, at: Date.now(), n: (prev && prev.n ? prev.n : 0) + 1 };
    return true;
  };
  HL.learnedCat = function (name) {
    const it = HL.learnedMap()[HL.learnKey(name)];
    return it && HL.CAT[it.cat] ? it.cat : null;
  };
  HL.learnedList = function (cat) {
    const m = HL.learnedMap();
    return Object.keys(m).map(k => Object.assign({ key: k }, m[k]))
      .filter(it => it && it.name && HL.CAT[it.cat])
      .filter(it => !cat || it.cat === cat)
      .sort((a, b) => (b.at || 0) - (a.at || 0));
  };
  HL.learnForget = function (key) {
    const m = HL.learnedMap();
    if (m[key]) { delete m[key]; return true; }
    return false;
  };
  /* 사전이 이 말을 이미 어느 카테고리로 알아듣는지 (모르면 null) */
  HL.dictCatOf = function (name) {
    const key = HL.learnKey(name);
    if (!key) return null;
    for (let i = 0; i < HL.DICT.length; i++) {
      const d = HL.DICT[i];
      for (let j = 0; j < (d.words || []).length; j++) {
        if (HL.learnKey(d.words[j]) === key) return d.cat;
      }
    }
    return null;
  };
  /* 지난 기록에서 배우기 — 시트 저장 때 놓친 말(예전 메모로 남은 말)도
     지금 들어 있는 카테고리 그대로 기억해 둔다. 사전이 아는 말은 건드리지 않는다. */
  HL.syncLearned = function () {
    const m = HL.learnedMap();
    let added = 0;
    (HL.state.entries || []).forEach(e => {
      if (!e || !e.name || HL.LEARN_CATS.indexOf(e.cat) === -1) return;
      if (e.src === 'sample') return;          /* 샘플 기록의 말까지 배우지는 않는다 */
      const key = HL.learnKey(e.name);
      if (!key || key.length < 2 || m[key]) return;
      /* 사전이 아는 말은 사전을 따른다 — 예전에 잘못 남긴 카테고리까지 굳히지 않게 */
      if (HL.dictCatOf(e.name)) return;
      m[key] = { name: String(e.name).trim().slice(0, 40), cat: e.cat, at: 0, n: 1 };
      added++;
    });
    return added;
  };

  /* ---------------- v26 — 많이 쓴 이름 순서 ----------------
     이름별 기록 횟수를 세어 자동완성 칩을 '내가 많이 쓰는 순서'로 놓는다. */
  HL.nameCounts = function (cat) {
    const map = {};
    (HL.state.entries || []).forEach(e => {
      if (!e || !e.name || HL.FIXED_CAT.indexOf(e.cat) !== -1) return;
      if (cat && e.cat !== cat) return;
      const key = HL.learnKey(e.name);
      if (!key) return;
      if (!map[key]) map[key] = { key: key, name: String(e.name).trim(), cat: e.cat, n: 0, last: '' };
      map[key].n++;
      const d = e.date + (e.time || '');
      if (d > map[key].last) map[key].last = d;
    });
    return map;
  };
  /* 많이 쓴 이름 → 최근 순. exclude는 빼고 센다 */
  HL.topNames = function (cat, limit, exclude) {
    const ex = (exclude || []).map(n => HL.learnKey(n));
    const m = HL.nameCounts(cat);
    const list = Object.keys(m).map(k => m[k])
      .filter(it => ex.indexOf(it.key) === -1)
      .sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))
      .map(it => it.name);
    return limit ? list.slice(0, limit) : list;
  };
  /* 시트 자동완성 칩 순서 — 많이 쓴 이름이 앞, 아직 안 쓴 기본 항목은 뒤에 기본 순서대로 */
  HL.presetOrder = function (cat, base) {
    const seen = {};
    const out = [];
    HL.topNames(cat).forEach(nm => {
      const k = HL.learnKey(nm);
      if (seen[k]) return;
      seen[k] = 1; out.push(nm);
    });
    (base || []).forEach(nm => {
      const k = HL.learnKey(nm);
      if (seen[k]) return;
      seen[k] = 1; out.push(nm);
    });
    HL.learnedList(cat).forEach(it => {
      const k = HL.learnKey(it.name);
      if (seen[k]) return;
      seen[k] = 1; out.push(it.name);
    });
    return out;
  };

  /* 한 줄 기록 위 빠른 입력 칩 — 내가 자주 쓰는 6가지가 앞, 그다음 많이 쓴 것, 마지막에 대표 예시 */
  HL.CORE_QUICK = ['순환운동', '뱃살운동', '엉덩이운동', '콧물', '코막힘', '허리 통증'];
  HL.quickPresets = function () {
    const m = HL.nameCounts();
    const cnt = nm => (m[HL.learnKey(nm)] || {}).n || 0;
    const core = HL.CORE_QUICK.map((nm, i) => ({ nm: nm, n: cnt(nm), i: i }))
      .sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.nm);
    const extra = HL.topNames(null, 3, HL.CORE_QUICK);
    const out = core.concat(extra);
    const seen = {};
    return out.filter(nm => { const k = HL.learnKey(nm); if (seen[k]) return false; seen[k] = 1; return true; })
      .map(nm => ({ t: nm, l: nm }))
      .concat([{ t: '아침 혈압 118/76', l: '아침 혈압 118/76' }]);
  };

  /* ---------------- 몸 불편 관리 (v14) ---------------- */
  HL.ISSUE_STAGES = [
    { key: 'warn',   label: '주의',    color: '#E2675F', tint: '#FCE3E1', deep: '#A5372F' },
    { key: 'manage', label: '관리 중', color: '#B9B3A9', tint: '#F1EFEA', deep: '#57545F' },
    { key: 'good',   label: '호전 중', color: '#4FC3A8', tint: '#D8F0E7', deep: '#147A65' },
    { key: 'done',   label: '완화됨',  color: '#8B8FE8', tint: '#EAEAFB', deep: '#3F429E' }
  ];
  HL.issueStage = k => HL.ISSUE_STAGES.filter(s => s.key === k)[0] || HL.ISSUE_STAGES[1];
  HL.ISSUE_AREAS = [
    { name: '호흡 · 눈', color: '#9E8EE0' },
    { name: '목 · 등 · 체형', color: '#4FC3A8' },
    { name: '습관 · 보행', color: '#F09A5C' }
  ];
  /* 수현님이 말한 7가지 — 첫 화면 추천 목록 */
  HL.ISSUE_PRESETS = [
    { name: '후비루', area: '호흡 · 눈' },
    { name: '눈 가려움', area: '호흡 · 눈' },
    { name: '뒷목 뻐근함', area: '목 · 등 · 체형' },
    { name: '등허리 통증', area: '목 · 등 · 체형' },
    { name: '전방경사', area: '목 · 등 · 체형' },
    { name: '편평등 · 일자목', area: '목 · 등 · 체형' },
    { name: '발 앞꿈치로 걷기', area: '습관 · 보행' }
  ];
  /* v42 — 불편 관리 정규화: 기존 care(string[])는 그대로 두고 pinned · careChecks · careStart를 안전하게 채운다 */
  HL.normIssue = function (it) {
    if (!it || typeof it !== 'object') return it;
    it.care = Array.isArray(it.care) ? it.care.filter(c => typeof c === 'string' && c.trim()) : [];
    it.log = Array.isArray(it.log) ? it.log : [];
    if (!HL.ISSUE_STAGES.some(st => st.key === it.status)) it.status = 'manage';
    it.pinned = it.pinned === true;
    const cc = (it.careChecks && typeof it.careChecks === 'object' && !Array.isArray(it.careChecks)) ? it.careChecks : {};
    const cs = (it.careStart && typeof it.careStart === 'object' && !Array.isArray(it.careStart)) ? it.careStart : {};
    const outC = {}, outS = {};
    it.care.forEach(c => {
      const m = cc[c];
      if (m && typeof m === 'object' && !Array.isArray(m)) {
        const days = {};
        Object.keys(m).forEach(d => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && m[d]) days[d] = true; });
        if (Object.keys(days).length) outC[c] = days;
      }
      if (typeof cs[c] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cs[c])) outS[c] = cs[c];
    });
    it.careChecks = outC;
    it.careStart = outS;
    return it;
  };

  /* ---------------- 저장소 ---------------- */
  HL.NAME = '바디체크';
  HL.TAGLINE = '건강 · 컨디션 · 분석';
  HL.KEY = 'healthlog:v1';
  HL.SAFETY_KEY = 'healthlog:v1:safety';   /* 초기화 직전 자동 안전 백업 (1개 보관) */
  HL.suppItemsFor = function (date) {
    const sets = (HL.state.supp.sets || []).slice().sort((a, b) => a.from < b.from ? -1 : 1);
    let items = sets.length ? sets[0].items.slice() : [];
    sets.forEach(s => { if (s.from <= date) items = s.items.slice(); });
    return items;
  };
  HL.suppDone = function (date) {
    const log = HL.state.suppLog[date] || [];
    return HL.suppItemsFor(date).filter(n => log.indexOf(n) !== -1);
  };
  HL.suppCount = function (date) {
    return { done: HL.suppDone(date).length, total: HL.suppItemsFor(date).length };
  };
  HL.setSuppDone = function (date, names) {
    HL.state.suppLog[date] = names.slice();
    HL.save();
  };

  /* 생리 주기 */
  HL.periods = function () {
    return (HL.state.cycle.periods || []).slice().sort((a, b) => a.start < b.start ? -1 : 1);
  };
  HL.periodInfo = function (date) {
    const len = HL.state.cycle.len || 28;
    const plen = HL.state.cycle.periodLen || 5;
    const ps = HL.periods();
    for (const p of ps) {
      const end = p.end || HL.addDays(p.start, plen - 1);
      if (date >= p.start && date <= end) {
        if (date === p.start) return { kind: 'start', day: 1, period: p };
        if (p.end && date === p.end) return { kind: 'end', day: HL.diffDays(p.start, date) + 1, period: p };
        return { kind: 'in', day: HL.diffDays(p.start, date) + 1, period: p };
      }
    }
    // 예정일
    const next = HL.nextPeriod();
    if (next && next.date && date >= next.date && date <= HL.addDays(next.date, plen - 1)) {
      return { kind: date === next.date ? 'exp-start' : 'expected', day: HL.diffDays(next.date, date) + 1 };
    }
    return null;
  };
  HL.nextPeriod = function () {
    const len = HL.state.cycle.len || 28;
    const today = HL.today();
    const ps = HL.periods();
    if (!ps.length) return null;
    let last = ps[ps.length - 1];
    if (last.end && last.end >= today) return { date: HL.addDays(last.start, len), days: HL.diffDays(today, HL.addDays(last.start, len)) };
    let next = HL.addDays(last.start, len);
    let guard = 0;
    while (next <= today && guard++ < 24) next = HL.addDays(next, len);
    return { date: next, days: HL.diffDays(today, next) };
  };
  HL.currentPeriod = function () {
    const today = HL.today();
    const ps = HL.periods();
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      const end = p.end || HL.addDays(p.start, (HL.state.cycle.periodLen || 5) - 1);
      if (today >= p.start && today <= HL.addDays(end, 0)) return p;
    }
    return null;
  };

  /* 상태 */
  HL.defaultState = () => ({
    v: 2,
    name: HL.NAME,
    entries: [],
    supp: { sets: [{ from: HL.addDays(HL.today(), -40), items: ['유산균', '비타민D', '오메가3', '철분'] }], products: [] },
    suppLog: {},
    cycle: { len: 28, periodLen: 5, periods: [] },
    checkups: [],
    files: [],
    wh: { url: '', key: '', room: '', lastAt: '', lastCount: 0 },
    whHidden: [],
    issues: [],
    calFilter: [],
    calExpand: false,
    patTab: 'browse',
    ckTab: 'hosp',
    /* v26 — 내가 등록한 말 → 카테고리 (한 줄 기록 자동 분류 학습) */
    learned: {},
    seeded: false
  });

  /* ---------------- 수면 · 체중 도우미 ---------------- */
  /* v38 — 수면 종류: 밤잠(night) · 낮잠(nap). sleepKind가 없는 예전 기록은 밤잠으로 본다. */
  HL.sleepKindOf = function (e) {
    if (!e || e.cat !== 'sleep') return 'night';
    if (e.sleepKind === 'nap') return 'nap';
    if (e.sleepKind === 'night') return 'night';
    return (Array.isArray(e.tags) && e.tags.indexOf('낮잠') !== -1) ? 'nap' : 'night';
  };
  HL.isNapSleep = function (e) { return HL.sleepKindOf(e) === 'nap'; };
  HL.sleepKindLabel = function (e) { return HL.isNapSleep(e) ? '낮잠' : '밤잠'; };
  HL.sleepKindTags = function (kind) { return kind === 'nap' ? ['수면', '낮잠'] : ['수면']; };
  HL.hoursFromText = function (text) {
    const t = String(text || '');
    let m = t.match(/(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?/);
    if (m) {
      let h = +m[1] + (+(m[2] || 0)) / 60;
      if (/반/.test(t)) h += 0.5;
      return Math.round(h * 100) / 100;
    }
    m = t.match(/(\d{1,3})\s*분\s*(?:잤|잠|수면)/);
    if (m) return Math.round((+m[1] / 60) * 100) / 100;
    return null;
  };
  HL.sleepHours = function (e) {
    if (!e) return null;
    if (typeof e.hours === 'number' && isFinite(e.hours)) return e.hours;
    return HL.hoursFromText(e.detail);
  };
  HL.fmtHours = function (h) {
    if (h == null || !isFinite(h)) return '-';
    const total = Math.round(h * 60);
    const hh = Math.floor(total / 60), mm = total % 60;
    if (!hh) return mm + '분';
    return hh + '시간' + (mm ? ' ' + mm + '분' : '');
  };
  HL.fmtHoursShort = function (h) {
    if (h == null || !isFinite(h)) return '-';
    return (Math.round(h * 10) / 10) + 'h';
  };
  /* v16 — 잠든·일어난 시각 중 하나만 있는 수면 기록도 NaN 없이 예쁘게
     v19 — 기상 시간이 있으면 늘 `기상 07:00 · 7시간 30분`처럼 기상 시간과 수면 시간을 함께 보여 준다 */
  HL.sleepLabel = function (e) {        /* 칩 · 목록 · 토스트용 */
    const h = HL.sleepHours(e);
    if (HL.isNapSleep(e)) {
      /* v38 — 낮잠은 늘 '낮잠'을 앞에 붙여 밤잠과 구분한다: 낮잠 1시간 (14:00 → 15:00) */
      const r = HL.sleepRange(e) || (e && e.sleepStart && !e.sleepEnd ? HL.fmtTime(e.sleepStart) : '');
      if (h != null) return '낮잠 ' + HL.fmtHours(h) + (r ? ' (' + r + ')' : '');
      if (r) return '낮잠 ' + r;
      if (e && e.sleepEnd) return '낮잠 기상 ' + HL.fmtTime(e.sleepEnd);
      return '낮잠';
    }
    if (e && e.sleepEnd) {
      const t = '기상 ' + HL.fmtTime(e.sleepEnd);
      return h != null ? t + ' · ' + HL.fmtHours(h) : t;
    }
    if (e && e.sleepStart) return '취침 ' + HL.fmtTime(e.sleepStart);
    if (h != null) return HL.fmtHours(h);
    return '-';
  };
  /* v19 — 달력 띠는 두 줄: 「기상 07:00」 + 「7h30m」
     v21 — 달력 3안: 기상 시각과 수면 시간을 한 줄로 「7:00 (7.5h)」
     v33 — 수면을 설친 날(quality='설침')은 달력 띠에 「설침 (7h)」로 한 줄 간결하게.
     시간이 있으면 시간을, 시간이 없으면 시각을 괄호에 붙인다. */
  HL.sleepBandParts = function (e) {
    const h = HL.sleepHours(e);
    /* v38 — 달력 띠에서도 낮잠을 밤잠과 구분: 「낮잠 (40m)」 */
    if (HL.isNapSleep(e)) {
      let sub = '';
      if (h != null) sub = '(' + HL.fmtHoursShort(h) + ')';
      else if (e.sleepEnd) sub = '(' + String(HL.fmtTime(e.sleepEnd)).replace(/^0/, '') + ')';
      else if (e.sleepStart) sub = '(' + String(HL.fmtTime(e.sleepStart)).replace(/^0/, '') + ')';
      return { text: '낮잠', sub: sub, one: true, nap: true };
    }
    if (e && e.quality === '설침') {
      let sub = '';
      if (h != null) sub = '(' + HL.fmtHoursShort(h) + ')';
      else if (e.sleepEnd) sub = '(' + String(HL.fmtTime(e.sleepEnd)).replace(/^0/, '') + ')';
      return { text: '설침', sub: sub, one: true, bad: true };
    }
    if (e && e.sleepEnd) {
      const t = String(HL.fmtTime(e.sleepEnd)).replace(/^0/, '');
      return { text: t, sub: h != null ? '(' + HL.fmtHoursShort(h) + ')' : '', one: true };
    }
    if (e && e.sleepStart) return { text: '취침 ' + HL.fmtTime(e.sleepStart), sub: '' };
    return { text: h != null ? HL.fmtHoursShort(h) : '-', sub: '' };
  };
  HL.sleepBand = function (e) {         /* 달력 띠 한 줄 버전 */
    const p = HL.sleepBandParts(e);
    return p.sub ? p.text + ' · ' + p.sub : p.text;
  };

  /* ---------------- 잠든 · 일어난 시각 (v15) ---------------- */
  HL.timeToMin = function (t) {
    const p = String(t || '').split(':');
    const h = +p[0], m = +p[1];
    if (!isFinite(h) || !isFinite(m)) return null;
    return h * 60 + m;
  };
  HL.fmtTime = function (t) {
    const m = HL.timeToMin(t);
    if (m == null) return '';
    return pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
  };
  /* 잠든 시각 → 일어난 시각으로 총 수면 시간을 계산한다 (자정 넘김 포함, 23:30 → 06:30 = 7시간) */
  HL.sleepDuration = function (start, end) {
    const a = HL.timeToMin(start), b = HL.timeToMin(end);
    if (a == null || b == null || a === b) return null;
    let d = b - a;
    const cross = d <= 0;
    if (cross) d += 24 * 60;
    if (d < 10 || d > 20 * 60) return null;     /* 잘못 잡은 시각 */
    return {
      mins: d, hours: Math.round((d / 60) * 100) / 100, cross: cross,
      start: HL.fmtTime(start), end: HL.fmtTime(end)
    };
  };
  /* v17 — 잠든 날짜·시각 ~ 일어난 날짜·시각으로 총 수면 시간을 계산한다.
     잠든 12/15 23:30 → 일어난 12/16 07:00 = 7시간 30분. 날짜가 없으면 시각만으로(자정 넘김) 계산. */
  HL.sleepSpan = function (sd, st, ed, et) {
    const a = HL.timeToMin(st), b = HL.timeToMin(et);
    if (a == null || b == null) return null;
    if (sd && ed) {
      const d = HL.diffDays(sd, ed) * 1440 + (b - a);
      if (d < 10 || d > 20 * 60) return null;
      return {
        mins: d, hours: Math.round((d / 60) * 100) / 100, cross: sd !== ed,
        startDate: sd, endDate: ed, start: HL.fmtTime(st), end: HL.fmtTime(et)
      };
    }
    if (a === b) return null;
    let d = b - a;
    const cross = d <= 0;
    if (cross) d += 24 * 60;
    if (d < 10 || d > 20 * 60) return null;
    return {
      mins: d, hours: Math.round((d / 60) * 100) / 100, cross: cross,
      startDate: '', endDate: '', start: HL.fmtTime(st), end: HL.fmtTime(et)
    };
  };
  /* 기록에 저장된 잠든 날짜 · 일어난 날짜 (v1~v16처럼 날짜가 없으면 시각으로 짐작) */
  HL.sleepEndDateOf = function (e) {
    if (!e) return '';
    return e.sleepEndDate || e.date || '';
  };
  HL.sleepStartDateOf = function (e) {
    if (!e) return '';
    if (e.sleepStartDate) return e.sleepStartDate;
    const ed = HL.sleepEndDateOf(e);
    if (!ed) return '';
    const a = HL.timeToMin(e.sleepStart), b = HL.timeToMin(e.sleepEnd);
    if (a != null && b != null && a >= b) return HL.addDays(ed, -1);   /* 23:30 → 07:00은 전날 잠듦 */
    return ed;
  };
  /* '23:30 → 06:30' · 날짜가 다르면 '12/15 23:30 → 12/16 07:00' (한쪽만 있으면 '') */
  HL.sleepRange = function (e) {
    if (!e || !e.sleepStart || !e.sleepEnd) return '';
    const s = HL.fmtTime(e.sleepStart), t = HL.fmtTime(e.sleepEnd);
    if (!s || !t) return '';
    const sd = HL.sleepStartDateOf(e), ed = HL.sleepEndDateOf(e);
    if (sd && ed && sd !== ed) return HL.md(sd) + ' ' + s + ' → ' + HL.md(ed) + ' ' + t;
    return s + ' → ' + t;
  };
  /* v19 — 날짜가 다른(전날 밤 → 다음 날 아침) 수면 기록은 잠든 날짜에도 `취침 23:30`으로 보여 준다.
     기록은 하나뿐이라 통계·평균·하루 기록 수에는 두 번 들어가지 않는다. */
  HL.sleepStartsOn = function (date) {
    if (!date) return [];
    return (HL.state.entries || []).filter(e =>
      e.cat === 'sleep' && !HL.isNapSleep(e) && e.sleepStart &&
      HL.sleepStartDateOf(e) === date && HL.sleepEndDateOf(e) !== date);
  };
  /* date 하루의 밤잠 기록 (v38 — 낮잠은 HL.sleepNapEntry) */
  HL.sleepEntry = function (date) {
    const list = (HL.state.entries || []).filter(e => e.cat === 'sleep' && !HL.isNapSleep(e) && e.date === date);
    return list.slice(-1)[0] || null;
  };
  /* v38 — date 하루의 마지막 낮잠 기록 */
  HL.sleepNapEntry = function (date) {
    const list = (HL.state.entries || []).filter(e => e.cat === 'sleep' && HL.isNapSleep(e) && e.date === date);
    return list.slice(-1)[0] || null;
  };
  HL.sleepBefore = function (date) {
    /* v17 — 기록은 깬 날짜에 남으므로 그날 기록을 먼저 본다 */
    return HL.sleepEntry(date) || HL.sleepEntry(HL.addDays(date, -1));
  };
  /* v38 — 밤잠만: 평균·추이·패턴 계산에 낮잠을 섞지 않는다 */
  HL.sleepNights = function () {
    return (HL.state.entries || []).filter(e => e.cat === 'sleep' && !HL.isNapSleep(e) && HL.sleepHours(e) != null)
      .sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
  };
  /* v38 — 낮잠 기록(시간이 있는 것) */
  HL.sleepNaps = function () {
    return (HL.state.entries || []).filter(e => e.cat === 'sleep' && HL.isNapSleep(e) && HL.sleepHours(e) != null)
      .sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
  };
  /* v38 — 하루 수면 합계: 밤잠과 낮잠을 나눠 더한다 (예: 밤 6시간 20분 · 낮잠 1시간) */
  HL.sleepDaySummary = function (date) {
    const out = { night: 0, nap: 0, total: 0, nightN: 0, napN: 0, text: '' };
    (HL.state.entries || []).forEach(e => {
      if (!e || e.cat !== 'sleep' || e.date !== date) return;
      const h = HL.sleepHours(e);
      if (HL.isNapSleep(e)) { out.napN++; if (h != null) out.nap += h; }
      else { out.nightN++; if (h != null) out.night += h; }
    });
    out.night = Math.round(out.night * 100) / 100;
    out.nap = Math.round(out.nap * 100) / 100;
    out.total = Math.round((out.night + out.nap) * 100) / 100;
    const bits = [];
    if (out.night > 0) bits.push('밤 ' + HL.fmtHours(out.night));
    if (out.nap > 0) bits.push('낮잠 ' + HL.fmtHours(out.nap));
    out.text = bits.join(' · ');
    return out;
  };
  HL.weightEntries = function () {
    return (HL.state.entries || []).filter(e => e.cat === 'weight')
      .sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
  };

  HL.load = function () {
    try {
      const raw = localStorage.getItem(HL.KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return null;
      const base = HL.defaultState();
      const out = Object.assign(base, s, {
        supp: Object.assign(base.supp, s.supp || {}),
        cycle: Object.assign(base.cycle, s.cycle || {}),
        entries: Array.isArray(s.entries) ? s.entries : [],
        suppLog: s.suppLog && typeof s.suppLog === 'object' ? s.suppLog : {},
        checkups: Array.isArray(s.checkups) ? s.checkups : [],
        files: Array.isArray(s.files) ? s.files : [],
        wh: Object.assign({ url: '', key: '', room: '', lastAt: '', lastCount: 0 }, s.wh || {}),
        whHidden: Array.isArray(s.whHidden) ? s.whHidden : [],
        issues: Array.isArray(s.issues) ? s.issues : [],
        calFilter: Array.isArray(s.calFilter) ? s.calFilter.filter(c => HL.CAT[c]) : [],
        calExpand: !!s.calExpand,
        patTab: (typeof s.patTab === 'string' && ['browse', 'pattern', 'issues'].indexOf(s.patTab) !== -1) ? s.patTab : 'browse',
        ckTab: (s.ckTab === 'checkup' || s.ckTab === 'hosp') ? s.ckTab : 'hosp',
        learned: (s.learned && typeof s.learned === 'object' && !Array.isArray(s.learned)) ? s.learned : {}
      });
      Object.keys(out.learned).forEach(k => {
        const it = out.learned[k];
        if (!it || typeof it !== 'object' || !HL.CAT[it.cat]) { delete out.learned[k]; return; }
        it.name = String(it.name || '').slice(0, 40);
        if (!it.name) delete out.learned[k];
      });
      out.issues.forEach(it => { if (it && typeof it === 'object') HL.normIssue(it); });
      if (!Array.isArray(out.supp.products)) out.supp.products = [];
      if (HL.migrate(out)) out.__migrated = true;
      return out;
    } catch (e) { return null; }
  };

  /* v1 → v2: '증상 · 수면' 기록을 수면 항목으로 옮기고 시간을 숫자로 보관 */
  HL.migrate = function (s) {
    let changed = false;
    /* 앱 이름 변경(오늘몸 → 바디체크): 옛 기본값만 새 이름으로, 직접 바꾼 이름은 그대로 */
    if (!s.name || s.name === '오늘몸') { s.name = HL.NAME; changed = true; }
    (s.entries || []).forEach(e => {
      if (!e || (e.cat !== 'symptom' && e.cat !== 'sleep')) return;
      if (e.cat === 'symptom' && e.name === '수면') {
        e.cat = 'sleep';
        e.name = '수면';
        e.tags = ['수면'];
        changed = true;
      }
      if (e.cat === 'sleep' && typeof e.hours !== 'number') {
        const h = HL.hoursFromText(e.detail);
        if (h != null) { e.hours = h; changed = true; }
      }
    });
    /* v28 — 예전 '증상·컨디션'의 컨디션 기록을 새 컨디션 카테고리(5단계)로 옮긴다 (하위 호환) */
    (s.entries || []).forEach(e => {
      if (!e) return;
      if (e.cat === 'symptom' && /컨디션/.test(String(e.name || ''))) {
        const lv = HL.condLevelFromName(e.name);
        e.cat = 'condition';
        e.cond = lv;
        e.condScore = HL.COND_SCORE[lv];
        e.name = lv;
        e.tags = ['컨디션', lv];
        e.intensity = '';
        changed = true;
      } else if (e.cat === 'condition') {
        const lv = HL.condOf(e);
        if (e.cond !== lv) { e.cond = lv; changed = true; }
        if (e.name !== lv) { e.name = lv; changed = true; }
        if (e.condScore !== HL.COND_SCORE[lv]) { e.condScore = HL.COND_SCORE[lv]; changed = true; }
      }
    });
    /* v29 — 병원 기록의 방문 이유(reasons)를 문자열 배열로 정리 (예전 기록은 없어도 그대로) */
    (s.entries || []).forEach(e => {
      if (!e || e.cat !== 'hospital' || e.reasons == null) return;
      const before = JSON.stringify(e.reasons);
      const rs = HL.normReasons(e.reasons);
      if (before !== JSON.stringify(rs)) { e.reasons = rs; changed = true; }
    });
    /* v43 — '식사' 종류를 '간식'으로 바꾸고, 그동안 '식사'로 남긴 기록은 '야식'으로 옮긴다.
       · foodTags의 '식사' → '야식' (중복 제거 · 순서 간식 → 외식 → 야식)
       · foodTags가 없으면 tags('식사'→'야식', '식사·야식'→'간식·야식')와 detail에서 종류를 읽어 foodTags를 채운다
       · 종류 말이 하나도 없던 옛 food 기록은 foodTags ['야식']으로 안전하게 보정
       · 이름은 음식 이름(라면·치킨 등)을 건드리지 않고, 이름 자체가 '식사'였던 기록만 '야식'(종류가 하나면 그 종류)으로 바꾼다
       · 여러 번 돌려도 같은 결과가 나오도록 이미 바뀐 기록은 건드리지 않는다 */
    (s.entries || []).forEach(e => {
      if (!e || e.cat !== 'food') return;
      const kindOf = t => HL.normFoodKind(t);
      let ch = false;
      /* 1) tags — '식사' → '야식', '식사·야식' → '간식·야식' */
      if (Array.isArray(e.tags)) {
        const nt = [];
        e.tags.forEach(t => {
          let v = t;
          if (t === '식사·야식') v = '간식·야식';
          else if (t === '식사') v = '야식';
          if (nt.indexOf(v) === -1) nt.push(v);
        });
        if (nt.join('\u0001') !== e.tags.join('\u0001')) { e.tags = nt; ch = true; }
      }
      /* 2) foodTags */
      if (Array.isArray(e.foodTags) && e.foodTags.length) {
        const nf = HL.sortFoodKinds(e.foodTags);
        if (nf.join('\u0001') !== e.foodTags.join('\u0001')) { e.foodTags = nf; ch = true; }
      } else {
        const fromTags = [];
        (e.tags || []).forEach(t => {
          if (t === '간식·야식' || t === '식사·야식') return;   /* 카테고리 라벨은 종류가 아니다 */
          const k = kindOf(t);
          if (k) fromTags.push(k);
        });
        const dparts = String(e.detail || '').split('·').map(p => p.trim()).filter(Boolean);
        const detailKinds = dparts.filter(p => kindOf(p) !== '').map(kindOf);
        const detailAllKinds = dparts.length > 0 && detailKinds.length === dparts.length;
        let kinds = HL.sortFoodKinds(fromTags.length ? fromTags : (detailAllKinds ? detailKinds : []));
        if (!kinds.length) kinds = ['야식'];   /* 옛 food 기록 안전 보정 */
        e.foodTags = kinds; ch = true;
      }
      /* 3) detail — 종류 말만 적힌 detail('식사' · '식사 · 외식' 등)이면 새 종류로 맞춘다 */
      const dparts = String(e.detail || '').split('·').map(p => p.trim()).filter(Boolean);
      if (dparts.length && dparts.every(p => kindOf(p) !== '')) {
        const nd = HL.sortFoodKinds(dparts.map(kindOf)).join(' · ');
        if (nd && nd !== e.detail) { e.detail = nd; ch = true; }
      }
      /* 4) 이름 자체가 '식사'였던 기록만 — 음식 이름은 건드리지 않는다 */
      if (e.name === '식사') {
        const kinds = HL.sortFoodKinds(e.foodTags);
        e.name = kinds.length === 1 ? kinds[0] : '야식';
        ch = true;
      }
      if (ch) changed = true;
    });
    /* v43 — 사전에서 '식사' 말을 뺐으니 예전에 배운 '식사'도 지운다 */
    if (s.learned && typeof s.learned === 'object' && !Array.isArray(s.learned)) {
      const lk = HL.learnKey('식사');
      if (s.learned[lk] && s.learned[lk].cat === 'food') { delete s.learned[lk]; changed = true; }
    }
    if (typeof s.v !== 'number' || s.v < 2) { s.v = 2; changed = true; }
    return changed;
  };

  let saveTimer = null;
  HL.save = function (now) {
    const write = () => {
      try { localStorage.setItem(HL.KEY, JSON.stringify(HL.state)); }
      catch (e) { HL.toast && HL.toast('저장 공간이 부족해 저장하지 못했어요'); }
    };
    if (now) { clearTimeout(saveTimer); write(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, 120);
  };

  HL.state = HL.load() || HL.defaultState();
  if (HL.state.__migrated) { delete HL.state.__migrated; HL.save(true); }
  HL.byDate = function (date) {
    return (HL.state.entries || []).filter(e => e.date === date)
      .sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0);
  };
  HL.indexByDate = function () {
    const map = new Map();
    (HL.state.entries || []).forEach(e => {
      if (!map.has(e.date)) map.set(e.date, []);
      map.get(e.date).push(e);
    });
    map.forEach(list => list.sort((a, b) => (a.time || '') < (b.time || '') ? -1 : 1));
    return map;
  };
  HL.entryLabel = function (e) {
    if (!e) return '';
    if (e.cat === 'bp') return (e.sys || '') + '/' + (e.dia || '');
    if (e.cat === 'weight') return (e.weight != null ? e.weight + 'kg' : '인바디');
    if (e.cat === 'sleep') return HL.sleepLabel(e);
    if (e.cat === 'condition') return '컨디션 ' + (HL.condOf(e) || '보통');
    return e.name || (HL.CAT[e.cat] || {}).label || '';
  };

  /* ---------------- 체중 · 인바디 기록 도우미 ---------------- */
  HL.weightBand = function (e) {
    if (!e) return '';
    if (e.weight == null) return e.fatPct != null ? '체지방 ' + e.fatPct + '%' : '인바디';
    return e.fatPct != null ? e.weight + '·' + Math.round(e.fatPct) + '%' : e.weight + 'kg';
  };
  HL.weightMeta = function (e) {
    if (!e) return '';
    const bits = [];
    if (e.muscle != null) bits.push('골격근 ' + e.muscle + 'kg');
    if (e.fatPct != null) bits.push('체지방 ' + e.fatPct + '%');
    if (e.fatMass != null) bits.push('체지방량 ' + e.fatMass + 'kg');
    if (e.visceral != null) bits.push('내장지방 ' + e.visceral + '레벨');
    if (e.memo) bits.push(e.memo);
    return bits.join(' · ');
  };

  /* ---------------- 샘플 데이터 ---------------- */
  HL.SAMPLE = function () {
    const T = HL.today();
    const D = n => HL.addDays(T, n);
    const RAW = [
      /* [offset, time, cat, name, detail, extra] */
      [-42, '09:10', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-41, '09:00', 'bp', '', '', { sys: 121, dia: 79, pulse: 74 }],
      [-39, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-37, '08:40', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '약함' }],
      [-36, '22:40', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-34, '15:00', 'symptom', '유독 피로', '오후부터 기운 없음', { tags: ['피로', '기력'], intensity: '보통' }],
      [-32, '10:20', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-32, '11:30', 'hospital', '이비인후과', '비염약 3일분', { tags: ['병원', '비염'], rx: '코 점막 부종 · 비염약 3일분', cost: 12000, reasons: ['알레르기 비염'] }],
      /* v38 — '낮잠 2시간'은 증상(졸림)이 아니라 낮잠 수면 기록으로 */
      [-30, '15:30', 'sleep', '수면', '2시간', { nap: true, napStart: '13:30', napEnd: '15:30' }],
      [-27, '22:40', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-26, '09:20', 'symptom', '눈 가려움', '눈을 자꾸 비빔', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-24, '08:50', 'bp', '', '', { sys: 124, dia: 80, pulse: 78 }],
      [-23, '15:10', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-22, '02:40', 'symptom', '불면', '새벽까지 뒤척', { tags: ['불면', '수면'], intensity: '심함' }],
      [-22, '07:20', 'sleep', '수면', '5시간 10분', { tags: ['수면'] }],
      [-19, '07:20', 'sleep', '수면', '6시간 40분', { tags: ['수면'], quality: '좋음' }],
      [-19, '09:30', 'exercise', '산전필테', '40분', { tags: ['운동', '근력'], intensity: '보통' }],
      [-17, '07:10', 'sleep', '수면', '6시간 10분', { tags: ['수면'] }],
      [-15, '07:30', 'sleep', '수면', '5시간 50분', { tags: ['수면'], wakes: 1 }],

      [-18, '14:00', 'symptom', '졸림', '종일 졸림', { tags: ['졸림', '과다수면'], intensity: '심함' }],
      [-17, '09:05', 'bp', '', '', { sys: 120, dia: 78, pulse: 72 }],
      [-16, '16:00', 'symptom', '유독 피로', '몸이 무거움', { tags: ['피로', '기력'], intensity: '심함' }],
      [-15, '22:10', 'food', '곱창', '야식', { tags: ['야식', '기름진'] }],
      [-14, '14:20', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],

      [-13, '07:15', 'sleep', '수면', '7시간', { tags: ['수면'], quality: '좋음' }],
      [-13, '08:10', 'bp', '', '', { sys: 118, dia: 76, pulse: 72 }],
      [-12, '07:05', 'sleep', '수면', '6시간 20분', { tags: ['수면'] }],

      [-13, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-13, '22:30', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-12, '09:10', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-12, '09:30', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-11, '07:20', 'sleep', '수면', '5시간 30분', { tags: ['수면'], wakes: 2, quality: '설침' }],
      [-11, '08:20', 'bp', '', '', { sys: 122, dia: 78, pulse: 70 }],
      [-10, '07:10', 'sleep', '수면', '6시간', { tags: ['수면'] }],

      [-11, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-10, '14:20', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-10, '21:00', 'symptom', '어깨 담', '오른쪽', { tags: ['어깨담', '근육'], intensity: '보통' }],
      [-9, '07:25', 'sleep', '수면', '5시간 50분', { tags: ['수면'], wakes: 1 }],
      [-9, '09:20', 'bp', '', '', { sys: 124, dia: 80, pulse: 76 }],

      [-9, '09:40', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-9, '11:00', 'hospital', '이비인후과', '코 점막 부종 · 비염 소견', { tags: ['병원', '비염'], rx: '비염약 3일분 · 코 세척', cost: 14500, reasons: ['목 이물감', '알레르기 비염'] }],
      [-8, '02:30', 'symptom', '불면', '새벽 2시 넘어 잠', { tags: ['불면', '수면'], intensity: '보통' }],
      [-8, '07:30', 'sleep', '수면', '6시간', { tags: ['수면'] }],
      [-8, '15:00', 'exercise', '산책', '30분', { tags: ['운동', '야외'], intensity: '약함' }],
      [-7, '07:15', 'sleep', '수면', '6시간 30분', { tags: ['수면'], quality: '좋음' }],
      [-7, '10:00', 'bp', '', '', { sys: 120, dia: 78, pulse: 74 }],
      [-6, '07:05', 'sleep', '수면', '7시간 10분', { tags: ['수면'], quality: '좋음' }],

      [-7, '10:30', 'hospital', '한의원', '소청룡탕 7일분 처방', { tags: ['병원', '한약'], rx: '소청룡탕 7일분', cost: 38000, next: HL.addDays(T, 7), reasons: ['목 찝힘', '등근육 부족'] }],
      [-6, '08:10', 'med', '소청룡탕', '1일째', { tags: ['한약'] }],
      [-6, '19:30', 'exercise', '순환운동', '25분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-5, '07:10', 'sleep', '수면', '5시간 40분', { tags: ['수면'] }],
      [-5, '08:10', 'med', '소청룡탕', '2일째', { tags: ['한약'] }],
      [-5, '15:40', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-5, '18:30', 'symptom', '콧물', '저녁에 심해짐', { tags: ['콧물', '비염'], intensity: '심함' }],
      [-5, '22:40', 'food', '곱창', '야식', { tags: ['야식', '기름진'] }],
      [-4, '01:20', 'symptom', '불면', '한 시간 넘게 뒤척', { tags: ['불면', '수면'], intensity: '보통' }],
      [-4, '08:10', 'med', '소청룡탕', '3일째', { tags: ['한약'] }],
      [-4, '15:20', 'symptom', '유독 피로', '오후부터 기운 없음', { tags: ['피로', '기력'], intensity: '보통' }],
      [-3, '07:00', 'sleep', '수면', '5시간 20분', { tags: ['수면'] }],
      [-3, '08:20', 'bp', '', '', { sys: 128, dia: 84, pulse: 80 }],
      [-3, '08:10', 'med', '소청룡탕', '4일째', { tags: ['한약'] }],
      [-3, '09:30', 'exercise', '산전필테', '40분', { tags: ['운동', '근력'], intensity: '보통' }],
      [-3, '20:40', 'symptom', '어깨 담', '왼쪽', { tags: ['어깨담', '근육'], intensity: '약함' }],
      [-2, '08:10', 'med', '소청룡탕', '5일째', { tags: ['한약'] }],
      [-2, '14:00', 'symptom', '유독 피로', '누워만 있었음', { tags: ['피로', '기력'], intensity: '심함' }],
      [-2, '15:00', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],
      [-2, '21:40', 'food', '차이나', '야식', { tags: ['야식', '밀가루'] }],
      [-2, '07:10', 'sleep', '수면', '5시간', { tags: ['수면'] }],
      [-1, '02:10', 'symptom', '불면', '새벽까지 뒤척', { tags: ['불면', '수면'], intensity: '보통' }],
      [-1, '07:10', 'sleep', '수면', '4시간 40분', { tags: ['수면'] }],
      [-1, '08:10', 'med', '소청룡탕', '6일째', { tags: ['한약'] }],
      [-1, '08:40', 'symptom', '눈 가려움', '눈을 자꾸 비빔', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-1, '16:30', 'sleep', '수면', '3시간', { nap: true, napStart: '13:30', napEnd: '16:30' }],
      [-1, '22:20', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [0, '08:10', 'med', '소청룡탕', '7일째 · 마지막 날', { tags: ['한약'] }],
      [0, '08:15', 'bp', '', '', { sys: 118, dia: 76, pulse: 71 }],
      [0, '09:30', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [0, '10:05', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '약함' }],
      [0, '14:50', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],
      [0, '19:20', 'exercise', '순환운동', '25분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [0, '07:05', 'sleep', '수면', '6시간 20분', { tags: ['수면'] }],

      /* 체중 · 인바디 (아침 공복 측정) */
      [-40, '07:20', 'weight', '체중', '', { weight: 54.6, muscle: 20.2, fatPct: 27.1, fatMass: 14.8, visceral: 5 }],
      [-27, '07:15', 'weight', '인바디', '', { weight: 54.1, muscle: 20.4, fatPct: 26.8, fatMass: 14.5, visceral: 5 }],
      [-14, '07:10', 'weight', '인바디', '', { weight: 53.5, muscle: 20.6, fatPct: 25.9, fatMass: 13.9, visceral: 4 }],
      [-2, '07:15', 'weight', '인바디', '', { weight: 52.4, muscle: 20.9, fatPct: 24.5, fatMass: 12.8, visceral: 4 }]
    ];
    const entries = RAW.map(r => {
      const e = {
        id: HL.uid('s'), date: D(r[0]), time: r[1], cat: r[2], name: r[3],
        detail: r[4] || '', tags: (r[5] && r[5].tags) || [HL.CAT[r[2]].label],
        intensity: (r[5] && r[5].intensity) || '', src: 'sample'
      };
      if (r[2] === 'bp') { e.sys = r[5].sys; e.dia = r[5].dia; e.pulse = r[5].pulse; }
      if (r[2] === 'sleep') {
        e.hours = HL.hoursFromText(e.detail);
        if (r[5] && r[5].nap) {
          e.sleepKind = 'nap'; e.tags = ['수면', '낮잠'];
          if (r[5].napStart) { e.sleepStart = r[5].napStart; e.sleepStartDate = e.date; }
          if (r[5].napEnd) { e.sleepEnd = r[5].napEnd; e.sleepEndDate = e.date; }
        }
        if (r[5] && r[5].wakes != null) e.wakes = r[5].wakes;
        if (r[5] && r[5].quality) e.quality = r[5].quality;
      }
      if (r[2] === 'weight') {
        e.weight = r[5].weight; e.muscle = r[5].muscle; e.fatPct = r[5].fatPct;
        e.fatMass = r[5].fatMass; e.visceral = r[5].visceral;
      }
      if (r[5] && r[5].rx) e.rx = r[5].rx;
      if (r[5] && r[5].cost) e.cost = r[5].cost;
      if (r[5] && r[5].next) e.next = r[5].next;
      if (r[5] && Array.isArray(r[5].reasons)) e.reasons = r[5].reasons.slice();
      return e;
    });

    const items = ['유산균', '비타민D', '오메가3', '철분'];
    const suppLog = {};
    for (let i = -13; i <= 0; i++) {
      const k = D(i);
      let done = items.slice();
      if (i % 5 === 0) done = ['유산균', '비타민D', '오메가3'];       // 3/4
      if (i % 7 === 0) done = ['유산균', '비타민D'];
      suppLog[k] = done;
    }
    suppLog[D(0)] = ['유산균', '비타민D', '오메가3'];  // 오늘은 철분 남음 → 원터치 체크 시연

    const cycle = {
      len: 28, periodLen: 5,
      periods: [
        { start: D(-31), end: D(-27) },
        { start: D(-3), end: null }
      ]
    };
    return {
      v: 2, name: HL.state.name || HL.NAME, entries,
      supp: { sets: [{ from: D(-40), items }] },
      suppLog, cycle, seeded: true,
      checkups: HL.SAMPLE_CHECKUPS ? HL.SAMPLE_CHECKUPS() : [],
      files: []
    };
  };

  /* 건강검진 샘플 (2024 · 2025) */
  HL.SAMPLE_CHECKUPS = function () {
    return [
      {
        id: 'sample-ck-2024', year: 2024, date: '2024-11-14', src: 'sample',
        verdict: '정상', memo: '특이 소견 없음 · 건강검진 결과 정상',
        items: { height: 163.2, weight: 56.8, bmi: 21.3, waist: 74, sbp: 108, dbp: 68,
          glucose: 88, hba1c: 5.3, chol: 188, hdl: 64, ldl: 103, tg: 84,
          ast: 18, alt: 14, ggt: 16, hgb: 13.4, cr: 0.68, egfr: 104 }
      },
      {
        id: 'sample-ck-2025', year: 2025, date: '2025-11-20', src: 'sample',
        verdict: '경계', memo: '공복혈당 96 · 총콜레스테롤 199 경계 — 6개월 뒤 재검',
        items: { height: 163.1, weight: 55.2, bmi: 20.8, waist: 71, sbp: 112, dbp: 70,
          glucose: 96, hba1c: 5.4, chol: 199, hdl: 61, ldl: 112, tg: 96,
          ast: 22, alt: 19, ggt: 21, hgb: 13.0, cr: 0.71, egfr: 101 }
      }
    ];
  };

  /* ---------------- 안전 백업 ---------------- */
  /* 어떤 기록이든 하나라도 들어 있는 상태인지 (entries 밖의 기록 포함) */
  HL.stateHasRecords = function (s) {
    s = s || {};
    const periods = (s.cycle && Array.isArray(s.cycle.periods)) ? s.cycle.periods : [];
    return !!( (Array.isArray(s.entries) && s.entries.length) ||
      periods.length ||
      Object.keys(s.suppLog || {}).length ||
      (Array.isArray(s.checkups) && s.checkups.length) ||
      (Array.isArray(s.files) && s.files.length) ||
      (Array.isArray(s.issues) && s.issues.length) );
  };

  /* 지우기·샘플 채우기 직전에 현재 기록을 통째로 1개 보관해 둔다 */
  HL.snapshotSafety = function (state) {
    try {
      let src = state;
      if (!src && HL.stateHasRecords(HL.state)) src = HL.state;
      if (!src) {
        const raw = localStorage.getItem(HL.KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && HL.stateHasRecords(parsed)) src = parsed;
      }
      if (!src || !HL.stateHasRecords(src)) return null;
      const payload = { at: new Date().toISOString(), app: 'healthlog', data: JSON.parse(JSON.stringify(src)) };
      localStorage.setItem(HL.SAFETY_KEY, JSON.stringify(payload));
      return payload;
    } catch (e) { return null; }
  };

  /* 보관해 둔 안전 백업을 되돌린다 (되돌리기 직전 상태는 :before-restore에 다시 보관) */
  HL.restoreSafety = function () {
    try {
      const raw = localStorage.getItem(HL.SAFETY_KEY);
      if (!raw) return null;
      const payload = JSON.parse(raw);
      const data = payload && payload.data;
      if (!data) return null;
      const now = localStorage.getItem(HL.KEY);
      if (now) { try { localStorage.setItem(HL.SAFETY_KEY + ':before-restore', now); } catch (e) {} }
      localStorage.removeItem(HL.SAFETY_KEY);
      HL.state = Object.assign(HL.defaultState(), data);
      HL.state.month = HL.state.month || HL.today().slice(0, 7);
      HL.state.selected = HL.state.selected || HL.today();
      /* v43 — 예전 버전에서 보관해 둔 안전 백업(‘식사’ 종류 등)도 되돌릴 때 같은 마이그레이션을 거친다 */
      if (HL.migrate) HL.migrate(HL.state);
      HL.save(true);
      if (HL.renderAll) HL.renderAll();
      if (HL.renderCheckup) HL.renderCheckup();
      return payload;
    } catch (e) { return null; }
  };

  HL.loadSample = function (silent) {
    /* 샘플은 상태를 통째로 바꿔치기하므로, 기존 기록이 있으면 먼저 안전 보관 */
    HL.snapshotSafety();
    const s = HL.SAMPLE();
    s.month = HL.state.month || HL.today().slice(0, 7);
    s.selected = HL.state.selected || HL.today();
    s.newIds = [];
    s.detail = null;
    s.hq = '';
    s.files = HL.state.files || [];
    /* 운동 허브 연결·제품 스펙은 샘플과 상관없이 그대로 유지 */
    s.wh = HL.state.wh;
    s.whHidden = HL.state.whHidden || [];
    /* 몸 불편 관리·달력 필터는 샘플과 상관없이 그대로 유지 */
    s.issues = HL.state.issues || [];
    s.calFilter = HL.state.calFilter || [];
    s.calExpand = !!HL.state.calExpand;
    s.patTab = HL.state.patTab || 'browse';
    s.ckTab = HL.state.ckTab || 'hosp';
    s.supp = s.supp || {};
    s.supp.products = (HL.state.supp && HL.state.supp.products) || [];
    HL.state = s;
    HL.save(true);
    if (!silent && HL.renderAll) HL.renderAll();
  };

  HL.clearSample = function () {
    /* 기록을 지우기 직전 상태를 자동으로 1개 보관해 둔다 */
    HL.snapshotSafety();
    const ids = (HL.state.files || []).map(f => f.id);
    HL.state.entries = [];
    HL.state.suppLog = {};
    HL.state.cycle.periods = [];
    HL.state.checkups = [];
    HL.state.files = [];
    HL.state.seeded = false;
    HL.save(true);
    if (HL.idb && ids.length) ids.forEach(id => HL.idb.del(id).catch(() => {}));
    if (HL.renderAll) HL.renderAll();
    if (HL.renderCheckup) HL.renderCheckup();
  };
})(window.HL);
