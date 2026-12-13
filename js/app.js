'use strict';

const MAX_SIDE = 1e75;
const MIN_SIDE = 1e-75;
const INTEGER_RADICAND_LIMIT = 1e8;
const RELATIVE_EPSILON = 1e-12;
const SVG_NS = 'http://www.w3.org/2000/svg';

const elements = {};

document.addEventListener('DOMContentLoaded', () => {
  elements.sideA = document.getElementById('sideA');
  elements.sideB = document.getElementById('sideB');
  elements.sideC = document.getElementById('sideC');
  elements.errorBox = document.getElementById('errorBox');
  elements.resultArea = document.getElementById('resultArea');
  elements.triangleSvg = document.getElementById('triangleSvg');
  elements.triangleType = document.getElementById('triangleType');
  elements.summaryS = document.getElementById('summaryS');
  elements.summaryArea = document.getElementById('summaryArea');
  elements.stepsContainer = document.getElementById('stepsContainer');

  document.getElementById('calculateBtn').addEventListener('click', calculateHeron);
  document.getElementById('clearBtn').addEventListener('click', clearForm);

  document.querySelectorAll('[data-example]').forEach((button) => {
    button.addEventListener('click', () => {
      const values = button.dataset.example.split(',').map(Number);
      setExample(...values);
    });
  });

  calculateHeron();
});

function toPersianDigits(value) {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(value).replace(/\d/g, (digit) => persianDigits[Number(digit)]);
}

function fmt(number) {
  if (!Number.isFinite(number)) return '—';
  if (number !== 0 && (Math.abs(number) >= 1e12 || Math.abs(number) < 1e-6)) {
    return number.toExponential(4).replace(/\.?0+e/, 'e');
  }
  return number.toFixed(4).replace(/\.?0+$/, '');
}

function setExample(a, b, c) {
  elements.sideA.value = a;
  elements.sideB.value = b;
  elements.sideC.value = c;
  calculateHeron();
}

function clearForm() {
  elements.sideA.value = '';
  elements.sideB.value = '';
  elements.sideC.value = '';
  hideError();
  elements.resultArea.hidden = true;
  elements.stepsContainer.replaceChildren();
  elements.triangleSvg.replaceChildren();
}

function showError(message) {
  elements.errorBox.textContent = message;
  elements.errorBox.style.display = 'block';
  elements.resultArea.hidden = true;
}

function hideError() {
  elements.errorBox.textContent = '';
  elements.errorBox.style.display = 'none';
}

function getInputValues() {
  return [elements.sideA, elements.sideB, elements.sideC].map((input) => input.valueAsNumber);
}

function validateSides(a, b, c) {
  const sides = [a, b, c];

  if (sides.some((side) => !Number.isFinite(side) || side <= 0)) {
    return 'لطفاً برای هر سه ضلع عدد مثبت و معتبر وارد کنید.';
  }

  if (sides.some((side) => side < MIN_SIDE || side > MAX_SIDE)) {
    return `برای حفظ دقت محاسبات، طول هر ضلع باید بین ${MIN_SIDE} و ${MAX_SIDE} باشد.`;
  }

  const scale = Math.max(a, b, c);
  const normalized = sides.map((side) => side / scale).sort((x, y) => x - y);
  if (normalized[0] + normalized[1] <= normalized[2]) {
    return [
      'با این سه عدد مثلث تشکیل نمی‌شود!',
      'طبق نامساوی مثلثی، مجموع طول هر دو ضلع باید از ضلع سوم بزرگ‌تر باشد:',
      `${fmt(a)} + ${fmt(b)} = ${fmt(a + b)} ${a + b > c ? '>' : '≤'} ${fmt(c)}`,
      `${fmt(a)} + ${fmt(c)} = ${fmt(a + c)} ${a + c > b ? '>' : '≤'} ${fmt(b)}`,
      `${fmt(b)} + ${fmt(c)} = ${fmt(b + c)} ${b + c > a ? '>' : '≤'} ${fmt(a)}`
    ].join('\n');
  }

  return null;
}

/*
 * Factorizes only small safe integer radicands. This avoids the old
 * unbounded O(sqrt(n)) loop for very large numbers.
 */
function simplifyRadical(value) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > INTEGER_RADICAND_LIMIT) {
    return null;
  }

  let remaining = value;
  let outside = 1;
  let inside = 1;

  for (let factor = 2; factor * factor <= remaining; factor += (factor === 2 ? 1 : 2)) {
    let exponent = 0;
    while (remaining % factor === 0) {
      remaining /= factor;
      exponent += 1;
    }

    if (exponent >= 2) {
      outside *= factor ** Math.floor(exponent / 2);
    }
    if (exponent % 2 === 1) {
      inside *= factor;
    }
  }

  if (remaining > 1) inside *= remaining;
  return { outside, inside };
}

function detectTriangleType(a, b, c) {
  const sorted = [a, b, c].sort((x, y) => x - y);
  const scale = sorted[2];
  const [x, y, z] = sorted.map((side) => side / scale);
  const largestSquare = z * z;
  const otherSquares = x * x + y * y;
  const angleTolerance = RELATIVE_EPSILON * Math.max(largestSquare, otherSquares);

  let angleType = 'مثلث حاده‌الزاویه (تند)';
  if (Math.abs(otherSquares - largestSquare) <= angleTolerance) {
    angleType = 'مثلث قائم‌الزاویه';
  } else if (otherSquares < largestSquare) {
    angleType = 'مثلث منفرجه‌الزاویه (باز)';
  }

  const sideTolerance = RELATIVE_EPSILON * scale;
  let sideType = 'مختلف‌الاضلاع';
  if (Math.max(Math.abs(a - b), Math.abs(b - c), Math.abs(a - c)) <= sideTolerance) {
    sideType = 'متساوی‌الاضلاع';
  } else if (
    Math.abs(a - b) <= sideTolerance ||
    Math.abs(b - c) <= sideTolerance ||
    Math.abs(a - c) <= sideTolerance
  ) {
    sideType = 'متساوی‌الساقین';
  }

  return `${sideType} • ${angleType}`;
}

function createSvgElement(tag, attributes = {}, textContent = '') {
  const element = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
  if (textContent) element.textContent = textContent;
  return element;
}

function drawTriangle(a, b, c) {
  const svg = elements.triangleSvg;
  svg.replaceChildren();

  // Normalize first to prevent overflow for large side lengths.
  const scaleSide = Math.max(a, b, c);
  const an = a / scaleSide;
  const bn = b / scaleSide;
  const cn = c / scaleSide;

  // A=(0,0), B=(c,0), AC=b, BC=a.
  const xC = (bn * bn + cn * cn - an * an) / (2 * cn);
  const ySquared = Math.max(0, bn * bn - xC * xC);
  const yC = Math.sqrt(ySquared);

  const minX = Math.min(0, cn, xC);
  const maxX = Math.max(0, cn, xC);
  const width = maxX - minX;
  const height = yC;

  if (!(width > 0) || !(height > 0) || !Number.isFinite(width + height)) {
    svg.appendChild(createSvgElement('text', {
      x: 160, y: 112, 'text-anchor': 'middle', 'font-size': 13, fill: '#475569'
    }, 'نمایش شکل برای این اعداد ممکن نیست'));
    return;
  }

  const padX = 55;
  const padY = 40;
  const availableWidth = 320 - padX * 2;
  const availableHeight = 220 - padY * 2;
  const drawingScale = Math.min(availableWidth / width, availableHeight / height);

  const offsetX = padX + (availableWidth - width * drawingScale) / 2 - minX * drawingScale;
  const offsetY = 220 - padY - (availableHeight - height * drawingScale) / 2;

  const pointA = { x: offsetX, y: offsetY };
  const pointB = { x: cn * drawingScale + offsetX, y: offsetY };
  const pointC = { x: xC * drawingScale + offsetX, y: offsetY - yC * drawingScale };

  const midC = { x: (pointA.x + pointB.x) / 2, y: (pointA.y + pointB.y) / 2 + 18 };
  const midB = { x: (pointA.x + pointC.x) / 2 - 18, y: (pointA.y + pointC.y) / 2 - 4 };
  const midA = { x: (pointB.x + pointC.x) / 2 + 18, y: (pointB.y + pointC.y) / 2 - 4 };

  svg.appendChild(createSvgElement('polygon', {
    points: `${pointA.x},${pointA.y} ${pointB.x},${pointB.y} ${pointC.x},${pointC.y}`,
    fill: '#dbeafe',
    stroke: '#1d4ed8',
    'stroke-width': 2.5,
    'stroke-linejoin': 'round'
  }));

  [pointA, pointB, pointC].forEach((point) => {
    svg.appendChild(createSvgElement('circle', {
      cx: point.x, cy: point.y, r: 3.5, fill: '#1e3a8a'
    }));
  });

  [
    { point: midC, text: `c = ${fmt(c)}` },
    { point: midB, text: `b = ${fmt(b)}` },
    { point: midA, text: `a = ${fmt(a)}` }
  ].forEach(({ point, text }) => {
    svg.appendChild(createSvgElement('text', {
      x: point.x, y: point.y, 'text-anchor': 'middle',
      'font-size': 12, 'font-weight': 700, fill: '#0f172a'
    }, text));
  });
}

function appendStep(container, number, title, description, mathLines) {
  const card = document.createElement('div');
  card.className = 'step-card';

  const header = document.createElement('div');
  header.className = 'step-header';

  const badge = document.createElement('span');
  badge.className = 'step-badge';
  badge.textContent = toPersianDigits(number);

  const heading = document.createElement('span');
  heading.textContent = title;
  header.append(badge, heading);

  const desc = document.createElement('div');
  desc.className = 'step-desc';
  desc.textContent = description;

  card.append(header, desc);

  mathLines.forEach((line) => {
    const math = document.createElement('div');
    math.className = line.highlight ? 'math-line highlight' : 'math-line';
    math.textContent = line.text;
    card.appendChild(math);
  });

  container.appendChild(card);
}

function buildSteps({ a, b, c, s, sa, sb, sc, radicand, area, simplified }) {
  const container = elements.stepsContainer;
  container.replaceChildren();

  appendStep(container, 1, 'بررسی شرط تشکیل مثلث (نامساوی مثلثی)',
    'ابتدا مطمئن می‌شویم که مجموع طول هر دو ضلع از ضلع سوم بزرگ‌تر است:',
    [
      { text: `${fmt(a)} + ${fmt(b)} = ${fmt(a + b)} > ${fmt(c)}` },
      { text: `${fmt(a)} + ${fmt(c)} = ${fmt(a + c)} > ${fmt(b)}` },
      { text: `${fmt(b)} + ${fmt(c)} = ${fmt(b + c)} > ${fmt(a)}` }
    ]);

  appendStep(container, 2, 'محاسبه نصف محیط مثلث (s)',
    'هر سه ضلع را با هم جمع می‌کنیم و بر ۲ تقسیم می‌کنیم تا مقدار s به دست آید:',
    [
      { text: 's = (a + b + c) ÷ 2' },
      { text: `s = (${fmt(a)} + ${fmt(b)} + ${fmt(c)}) ÷ 2 = ${fmt(a + b + c)} ÷ 2 = ${fmt(s)}` }
    ]);

  appendStep(container, 3, 'محاسبه تفاضل نصف محیط از هر ضلع',
    `مقدار s = ${toPersianDigits(fmt(s))} را منهای تک‌تک ضلع‌ها می‌کنیم:`,
    [
      { text: `(s - a) = ${fmt(s)} - ${fmt(a)} = ${fmt(sa)}` },
      { text: `(s - b) = ${fmt(s)} - ${fmt(b)} = ${fmt(sb)}` },
      { text: `(s - c) = ${fmt(s)} - ${fmt(c)} = ${fmt(sc)}` }
    ]);

  const radicalLines = [
    { text: 'A = √( s × (s - a) × (s - b) × (s - c) )' },
    { text: `A = √( ${fmt(s)} × ${fmt(sa)} × ${fmt(sb)} × ${fmt(sc)} )` },
    { text: `A = √( ${fmt(radicand)} )` }
  ];

  if (simplified && simplified.inside === 1) {
    radicalLines.push({ text: `A = ${simplified.outside}  (مساحت دقیق)`, highlight: true });
  } else if (simplified && simplified.outside > 1) {
    radicalLines.push({
      text: `A = √( ${simplified.outside}² × ${simplified.inside} ) = ${simplified.outside}√${simplified.inside}`
    });
    radicalLines.push({
      text: `A = ${simplified.outside}√${simplified.inside} ≈ ${fmt(area)}`,
      highlight: true
    });
  } else {
    radicalLines.push({ text: `A ≈ ${fmt(area)}`, highlight: true });
  }

  appendStep(container, 4, 'جایگذاری اعداد در فرمول قضیه هرون و محاسبه مساحت',
    'حالا عدد s و سه عدد مرحله قبل را داخل رادیکال جایگذاری و ضرب می‌کنیم:',
    radicalLines);
}

function calculateHeron() {
  const [a, b, c] = getInputValues();
  const error = validateSides(a, b, c);

  if (error) {
    showError(error);
    return;
  }

  const scale = Math.max(a, b, c);
  const an = a / scale;
  const bn = b / scale;
  const cn = c / scale;
  const normalizedS = (an + bn + cn) / 2;
  const s = scale * normalizedS;
  const sa = s - a;
  const sb = s - b;
  const sc = s - c;

  // Kahan's rearrangement of Heron's formula is more stable for thin triangles.
  const sorted = [an, bn, cn].sort((x, y) => y - x);
  const [x, y, z] = sorted;
  const normalizedRadicand = (x + (y + z)) * (z - (x - y)) *
    (z + (x - y)) * (x + (y - z)) / 16;
  const normalizedArea = Math.sqrt(Math.max(0, normalizedRadicand));
  const area = (scale * normalizedArea) * scale;
  const radicand = normalizedRadicand * scale * scale * scale * scale;

  if (!Number.isFinite(s) || !Number.isFinite(area) || area <= 0 || !Number.isFinite(radicand)) {
    showError('این اعداد خارج از محدوده دقت محاسبات مرورگر هستند. لطفاً ضلع‌های کوچک‌تر و متناسب‌تری وارد کنید.');
    return;
  }

  hideError();
  elements.resultArea.hidden = false;

  // Exact radical simplification is attempted only when the radicand is
  // demonstrably close to a safe integer and small enough to factor quickly.
  const nearestInteger = Math.round(radicand);
  const integerTolerance = Number.EPSILON * Math.max(1, Math.abs(radicand)) * 16;
  const isNearInteger = Math.abs(radicand - nearestInteger) <= integerTolerance;
  const simplified = isNearInteger && nearestInteger <= INTEGER_RADICAND_LIMIT
    ? simplifyRadical(nearestInteger)
    : null;

  let exactText;
  if (simplified && simplified.inside === 1) {
    exactText = fmt(simplified.outside);
  } else if (simplified && simplified.outside > 1) {
    exactText = `${simplified.outside}√${simplified.inside} ≈ ${fmt(area)}`;
  } else {
    exactText = `≈ ${fmt(area)}`;
  }

  elements.summaryS.textContent = `s = ${fmt(s)}`;
  elements.summaryArea.textContent = `A = ${exactText}`;
  elements.triangleType.textContent = detectTriangleType(a, b, c);

  drawTriangle(a, b, c);
  buildSteps({ a, b, c, s, sa, sb, sc, radicand, area, simplified });
}
