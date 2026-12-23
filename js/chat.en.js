// English edition of the document-grounded chat demo (see chat.js for the Korean one).
// No language model: it retrieves the closest passage from a small knowledge base of a fictional
// company and shows it as the evidence. Questions with no close passage get an explicit
// "not in the documents" answer. Matching is on stemmed words rather than character pairs.
(function (root) {
  'use strict';

  var DOCS = ['Product datasheet', 'Installation guide', 'Warranty & service policy', 'Ordering & delivery guide'];

  // a: the answer shown, q: the passage quoted as evidence, keys: other words customers use
  var KB = [
    { src: 'Datasheet 2.1', keys: 'range distance far near maximum minimum max min meters metres measure reach',
      a: 'The HB-200 measures from 0.1 m to 12 m. Low-reflectivity targets such as black objects are measured up to 8 m.',
      q: 'Measuring range 0.1–12 m (90 % reflectivity). Up to 8 m for 10 % reflectivity targets.' },
    { src: 'Datasheet 2.2', keys: 'accuracy accurate error precision precise resolution tolerance',
      a: 'Within 1 m it is accurate to ±2 mm. Beyond that, the error is ±1 % of the reading.',
      q: 'Accuracy ±2 mm (0.1–1 m), ±1 % (over 1 m). Resolution 1 mm.' },
    { src: 'Datasheet 3.1', keys: 'outdoor outdoors outside waterproof water rain dust dusty sunlight sun underwater ip rating wet',
      a: 'Yes, it can be used outdoors. It is rated IP65 for water and dust and works in direct sunlight up to 100,000 lux. It cannot be used underwater.',
      q: 'Protection rating IP65. Ambient light immunity 100,000 lux. Not for underwater use.' },
    { src: 'Datasheet 3.2', keys: 'temperature operating cold hot heat freezing winter summer freezer degrees celsius',
      a: 'It operates between −20 °C and 60 °C.',
      q: 'Operating temperature −20 to 60 °C, storage −30 to 70 °C, non-condensing.' },
    { src: 'Datasheet 4.1', keys: 'power supply voltage volt volts consumption watts interface communication rs-485 rs485 ethernet modbus cable connect connection protocol',
      a: 'It runs on 12–24 V DC and draws 2.5 W. It supports two interfaces: RS-485 and Ethernet.',
      q: 'Power 12–24 V DC, consumption 2.5 W. Interfaces: RS-485 (Modbus RTU), Ethernet (TCP).' },
    { src: 'Datasheet 1.2', keys: 'size weight weigh dimensions big heavy grams width height length small',
      a: 'It measures 62 × 48 × 35 mm and weighs 140 g.',
      q: 'Dimensions 62 × 48 × 35 mm, weight 140 g (without cable).' },
    { src: 'Installation guide 2.3', keys: 'install installation mount mounting bracket screw screws glass window through zero calibration calibrate setup',
      a: 'Fix it to the bracket with four M4 screws. After mounting, run the zero calibration once; it takes about 10 seconds. It cannot measure through a glass window because of reflections.',
      q: 'Fix to the bracket with four M4 screws. Run zero calibration (about 10 s) after installation. Measuring through glass or acrylic is not supported due to reflection.' },
    { src: 'Installation guide 4.1', keys: 'software program sdk example code python windows linux os operating system develop integrate integration api',
      a: 'There is a configuration program for Windows and Linux, and Python example code is included.',
      q: 'The configuration program supports Windows 10 or later and Ubuntu 20.04 or later. Python examples are provided.' },
    { src: 'Warranty & service 1', keys: 'warranty guarantee period years long covered cover excluded drop dropped flooding',
      a: 'The warranty runs for 2 years from the date of purchase. Damage from dropping or flooding is not covered.',
      q: 'The warranty period is 2 years from the date of purchase. Failures caused by dropping, flooding or unauthorised disassembly are excluded.' },
    { src: 'Warranty & service 3', keys: 'repair broken broke fault faulty service shipping cost return replace replacement failure pays pay',
      a: 'Repairs are completed within 5 business days of receipt. During the warranty period the company pays shipping both ways.',
      q: 'Repairs are completed within 5 business days of receipt. Round-trip shipping is paid by the company during the warranty period.' },
    { src: 'Ordering & delivery 2', keys: 'delivery deliver lead time ship dispatch stock bulk order when arrive receive long units',
      a: 'In-stock units ship within 3 business days. Orders of 50 units or more take 3 weeks.',
      q: 'Ships within 3 business days when in stock. 50 units or more: 3 weeks after order.' },
    { src: 'Ordering & delivery 1', keys: 'quote quotation price pricing cost much buy purchase inquiry sales contact discount',
      a: 'Pricing depends on quantity, so the documents list no fixed price. Tell us the quantity and intended use and we will send a quote within 1 business day.',
      q: 'Pricing is quoted by quantity. A quotation is sent within 1 business day of receiving the quantity and intended use.' }
  ];

  var MISS = "The documents I was given don't cover that. I won't guess. If you like, I can pass your question on to a person.";

  var STOP = {};
  ('a an the is are was were be been am do does did can could will would should shall may might must it its this that these those ' +
   'i you we they he she me my your our their us them of in on at to for from with by and or but not no if how what when where which who why ' +
   'there here have has had as about into than then so up down out over under again any some many very just also get got need want like please ' +
   'tell know use used using work works hb 200 hb200 hb-200 sensor product device thing one it\'s whats')
    .split(' ').forEach(function (w) { STOP[w] = 1; });

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
    if (w.length > 4 && /e$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  // text -> stemmed content words ("when" is a key for delivery, so stop words apply to questions only)
  function terms(text, isQuery) {
    var out = [];
    text.toLowerCase().replace(/[’']s\b/g, '').split(/[^0-9a-z]+/).forEach(function (w) {
      if (w.length < 2 || (isQuery && STOP[w] && w !== 'when' && w !== 'much')) return;
      out.push(stem(w));
    });
    return out;
  }

  var index = KB.map(function (p) {
    var set = {}, keyset = {};
    terms(p.keys + ' ' + p.a + ' ' + p.q, false).forEach(function (t) { set[t] = 1; });
    terms(p.keys, false).forEach(function (t) { keyset[t] = 1; });
    return { set: set, keyset: keyset };
  });
  var df = {};
  index.forEach(function (ix) { Object.keys(ix.set).forEach(function (t) { df[t] = (df[t] || 0) + 1; }); });
  function idf(t) { return Math.log(1 + KB.length / (df[t] || 0.5)); }

  // returns { hit: passage | null, score }
  function ask(question) {
    var qs = terms(question, true);
    if (qs.length === 0) return { hit: null, score: 0 };
    var total = 0;
    qs.forEach(function (t) { total += idf(t); });
    var best = -1, bestScore = 0, bestCount = 0;
    index.forEach(function (ix, i) {
      var s = 0, n = 0;
      qs.forEach(function (t) {
        if (ix.set[t]) { s += idf(t) * (ix.keyset[t] ? 1.5 : 1); n++; }
      });
      s /= total;
      if (s > bestScore) { bestScore = s; best = i; bestCount = n; }
    });
    if (best < 0 || bestScore < 0.34 || (bestCount < 2 && bestScore < 0.9)) return { hit: null, score: bestScore };   // a lone matching word must be the whole question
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
    var wait = add('bot wait', 'Searching the documents…');
    setTimeout(function () {
      var r = ask(question);
      wait.classList.remove('wait');
      if (/^\s*(hello|hi|hey|good (morning|afternoon|evening))\b/i.test(question)) { wait.textContent = 'Hello. What would you like to know?'; return; }
      if (!r.hit) { wait.textContent = MISS; log.scrollTop = log.scrollHeight; return; }
      wait.textContent = r.hit.a;
      var d = document.createElement('details');
      var s = document.createElement('summary');
      s.textContent = 'Source · ' + r.hit.src;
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

  ['What is the measuring range?', 'Can it be used outdoors?', 'How long is the warranty?', 'How much does it cost?', 'Is it better than competitors?']
    .forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = q;
      b.addEventListener('click', function () { send(q); });
      chips.appendChild(b);
    });

  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); input.value = ''; });

  add('bot', 'Hello. I can answer questions about the HB-200 distance sensor: specifications, installation, warranty and ordering.');
})(typeof window !== 'undefined' ? window : globalThis);
