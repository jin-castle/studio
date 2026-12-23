// Document-grounded chat demo. No language model: it retrieves the closest passage from a small
// knowledge base of a fictional company and shows it as the evidence. Questions with no close
// passage get an explicit "not in the documents" answer.
(function (root) {
  'use strict';

  var DOCS = ['제품 사양서', '설치 안내서', '보증·A/S 규정', '주문·납품 안내'];

  // a: the answer shown, q: the passage quoted as evidence, keys: other words customers use
  var KB = [
    { src: '제품 사양서 2.1', keys: '측정 거리 범위 최대 최소 몇 미터 얼마나 멀리 가까이',
      a: 'HB-200은 0.1 m부터 12 m까지 측정합니다. 검은 물체처럼 반사율이 낮은 대상은 최대 8 m까지입니다.',
      q: '측정 범위 0.1~12 m(반사율 90 % 기준). 반사율 10 % 대상은 최대 8 m.' },
    { src: '제품 사양서 2.2', keys: '정확도 오차 정밀도 얼마나 정확 분해능',
      a: '1 m 이내에서는 ±2 mm, 그보다 먼 거리에서는 측정값의 ±1 %입니다.',
      q: '정확도 ±2 mm(0.1~1 m), ±1 %(1 m 초과). 분해능 1 mm.' },
    { src: '제품 사양서 3.1', keys: '실외 야외 방수 방진 빗물 맞아 햇빛 직사광 물속 수중 밖에서',
      a: '실외에서 쓸 수 있습니다. 방수·방진 등급은 IP65이고 직사광 10만 lux까지 동작합니다. 물속에서는 쓸 수 없습니다.',
      q: '보호 등급 IP65. 주변광 내성 100,000 lux. 수중 사용 불가.' },
    { src: '제품 사양서 3.2', keys: '동작 온도 사용 온도 추위 더위 영하 겨울 여름 냉동 창고',
      a: '영하 20 ℃에서 60 ℃ 사이에서 동작합니다.',
      q: '동작 온도 −20~60 ℃, 보관 온도 −30~70 ℃, 결로 없을 것.' },
    { src: '제품 사양서 4.1', keys: '전원 전압 소비 전력 통신 인터페이스 RS-485 이더넷 연결 케이블 볼트 동작',
      a: '전원은 DC 12~24 V이고 소비 전력은 2.5 W입니다. 통신은 RS-485와 이더넷 두 가지를 지원합니다.',
      q: '전원 DC 12~24 V, 소비 전력 2.5 W. 인터페이스 RS-485(Modbus RTU), 이더넷(TCP).' },
    { src: '제품 사양서 1.2', keys: '크기 무게 치수 외형 가로 세로 높이 몇 그램',
      a: '크기는 62 × 48 × 35 mm, 무게는 140 g입니다.',
      q: '외형 62 × 48 × 35 mm, 무게 140 g(케이블 제외).' },
    { src: '설치 안내서 2.3', keys: '설치 고정 브래킷 나사 장착 유리 유리창 창문 너머 영점 보정 달아 다는',
      a: 'M4 나사 4개로 브래킷에 고정합니다. 설치한 뒤 영점 보정을 10초 동안 한 번 실행해야 합니다. 유리창 너머로는 반사 때문에 측정할 수 없습니다.',
      q: '브래킷에 M4 나사 4개로 고정한다. 설치 후 영점 보정(약 10초)을 실행한다. 유리·아크릴 너머 측정은 반사로 인해 지원하지 않는다.' },
    { src: '설치 안내서 4.1', keys: '소프트웨어 프로그램 SDK 예제 코드 파이썬 윈도우 리눅스 운영체제 개발 연동',
      a: 'Windows와 Linux용 설정 프로그램이 있고, Python 예제 코드를 함께 드립니다.',
      q: '설정 프로그램은 Windows 10 이상, Ubuntu 20.04 이상을 지원한다. Python 예제를 제공한다.' },
    { src: '보증·A/S 규정 1조', keys: '보증 기간 무상 몇 년 워런티 품질 보증 제외 낙하 침수',
      a: '보증 기간은 구입일로부터 2년입니다. 떨어뜨리거나 물에 잠겨 생긴 고장은 보증에서 빠집니다.',
      q: '보증 기간은 구입일로부터 2년으로 한다. 낙하, 침수, 임의 분해로 인한 고장은 제외한다.' },
    { src: '보증·A/S 규정 3조', keys: '수리 고장 AS A/S 접수 며칠 택배 배송비 교환 반품 서비스 센터',
      a: '수리는 접수 후 영업일 5일 안에 끝냅니다. 보증 기간 안에는 왕복 택배비를 회사가 부담합니다.',
      q: '수리는 접수일로부터 영업일 5일 이내 완료한다. 보증 기간 내 왕복 운송비는 당사가 부담한다.' },
    { src: '주문·납품 안내 2', keys: '납기 배송 출고 며칠 재고 대량 주문 언제 받을 받아 도착 걸려 걸리',
      a: '재고가 있으면 영업일 3일 안에 출고합니다. 50대 이상 주문은 3주가 걸립니다.',
      q: '재고 보유 시 영업일 3일 이내 출고. 50대 이상은 주문 후 3주.' },
    { src: '주문·납품 안내 1', keys: '견적 가격 얼마 비용 단가 구매 문의 담당자 연락 상담',
      a: '가격은 수량에 따라 달라서 자료에 정해진 금액이 없습니다. 수량과 용도를 알려 주시면 영업일 1일 안에 견적을 보내 드립니다.',
      q: '가격은 수량별 견적으로 안내한다. 수량과 용도를 접수하면 영업일 1일 이내 견적서를 발송한다.' }
  ];

  var MISS = '넣어 둔 자료에는 그 내용이 없습니다. 지어내서 답하지 않고, 원하시면 담당자에게 질문을 넘기겠습니다.';

  function grams(s) {
    s = s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
    var out = [];
    for (var i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    return out;
  }

  var index = KB.map(function (p) {
    var set = {};
    grams(p.keys + ' ' + p.a + ' ' + p.q).forEach(function (g) { set[g] = 1; });
    // key words are matched as whole words too, so each gram of a key counts double
    var keyset = {};
    p.keys.split(' ').forEach(function (k) { grams(k).forEach(function (g) { keyset[g] = 1; }); });
    return { set: set, keyset: keyset };
  });
  var df = {};
  index.forEach(function (ix) { Object.keys(ix.set).forEach(function (g) { df[g] = (df[g] || 0) + 1; }); });
  function idf(g) { return Math.log(1 + KB.length / (df[g] || 0.5)); }

  var SUFFIX = /(주세요|싶어요|에서도|에서는|으로는|인가요|한가요|은가요|는가요|되나요|됩니까|하나요|합니까|있나요|있어요|이에요|습니까|입니까|에서|으로|까지|부터|보다|하고|하면|이면|나요|까요|가요|예요|어요|아요|해요|돼요|은|는|이|가|을|를|에|의|도|로|면|요|줘)$/;
  var STOP = {};
  '어떻게 얼마나 얼마 혹시 가능 가능한 무엇 어떤 어느 있는 있을 되는 되나 알려 궁금 궁금해 관련 대해 대한 경우 그리고 그럼 이거 제품 센서 hb200 써도 쓰면 받고 싶어 방식 누가'
    .split(' ').forEach(function (w) { STOP[w] = 1; });

  // question -> content grams: split into words, drop particles/endings and filler words,
  // then take character pairs inside each word only
  function queryGrams(question) {
    var out = [];
    question.toLowerCase().split(/\s+/).forEach(function (w) {
      w = w.replace(/[^0-9a-z가-힣]/g, '');
      for (var k = 0; k < 2; k++) {
        var t = w.replace(SUFFIX, '');
        if (t.length === 0) { w = ''; break; }   // the whole word was an ending ("되나요")
        if (t.length >= 2) w = t;
      }
      if (w.length < 2 || STOP[w]) return;
      for (var i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2));
    });
    return out;
  }

  // returns { hit: passage | null, score }
  function ask(question) {
    var qs = queryGrams(question);
    if (qs.length === 0) return { hit: null, score: 0 };
    var total = 0;
    qs.forEach(function (g) { total += idf(g); });
    var best = -1, bestScore = 0, bestCount = 0;
    index.forEach(function (ix, i) {
      var s = 0, n = 0;
      qs.forEach(function (g) {
        if (ix.set[g]) { s += idf(g) * (ix.keyset[g] ? 1.5 : 1); n++; }
      });
      s /= total;
      if (s > bestScore) { bestScore = s; best = i; bestCount = n; }
    });
    if (best < 0 || bestScore < 0.34 || (bestCount < 2 && bestScore < 0.6)) return { hit: null, score: bestScore };
    return { hit: KB[best], score: bestScore };
  }

  root.__chat = { ask: ask, KB: KB };
  if (typeof document === 'undefined') return;

  var log = document.getElementById('chatlog');
  if (!log) return;
  var form = document.getElementById('chatform');
  var input = document.getElementById('chatinput');
  var chips = document.getElementById('chips');
  var doclist = document.getElementById('doclist');

  DOCS.forEach(function (d) { var li = document.createElement('li'); li.textContent = d; doclist.appendChild(li); });

  function add(cls, text) {
    var el = document.createElement('div');
    el.className = 'msg ' + cls;
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function reply(question) {
    var wait = add('bot wait', '자료를 찾는 중…');
    setTimeout(function () {
      var r = ask(question);
      wait.classList.remove('wait');
      if (/^(안녕|반갑|hello|hi\b)/i.test(question)) { wait.textContent = '안녕하세요. 궁금한 점을 물어보세요.'; return; }
      if (!r.hit) { wait.textContent = MISS; log.scrollTop = log.scrollHeight; return; }
      wait.textContent = r.hit.a;
      var d = document.createElement('details');
      var s = document.createElement('summary');
      s.textContent = '근거 · ' + r.hit.src;
      var b = document.createElement('blockquote');
      b.textContent = r.hit.q;
      d.appendChild(s); d.appendChild(b);
      wait.appendChild(d);
      log.scrollTop = log.scrollHeight;
    }, 450);
  }

  function send(text) {
    text = text.trim();
    if (!text) return;
    add('user', text);
    reply(text);
  }

  ['측정 거리는 얼마나 되나요?', '실외에서도 쓸 수 있나요?', '보증 기간이 어떻게 되나요?', '가격이 얼마예요?', '경쟁사 제품보다 좋은가요?']
    .forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = q;
      b.addEventListener('click', function () { send(q); });
      chips.appendChild(b);
    });

  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); input.value = ''; });

  add('bot', '안녕하세요. HB-200 거리 센서에 대해 사양, 설치, 보증, 주문 관련 질문에 답해 드립니다.');
})(typeof window !== 'undefined' ? window : globalThis);
