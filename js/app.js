(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const fields = ["sideA", "sideB", "sideC"];
  const MAX_SIDE = 1e75;
  const MIN_SIDE = 1e-75;
  const SVG_NS = "http://www.w3.org/2000/svg";

  function persianDigits(value) {
    return String(value).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  }

  function fmt(value, digits = 6) {
    if (!Number.isFinite(value)) return "—";
    if (value === 0) return "۰";
    const abs = Math.abs(value);
    let out;
    if (abs >= 1e9 || abs < 1e-6) out = value.toExponential(4);
    else out = Number(value.toPrecision(digits)).toString();
    return persianDigits(out);
  }

  function readSides() {
    return fields.map(id => {
      const raw = $(id).value.trim();
      return raw === "" ? NaN : Number(raw);
    });
  }

  function showError(message) {
    $("errorBox").textContent = message;
    $("errorBox").hidden = false;
    $("resultArea").hidden = true;
  }

  function hideError() {
    $("errorBox").textContent = "";
    $("errorBox").hidden = true;
  }

  function validateSides(values) {
    if (values.some(v => !Number.isFinite(v) || v <= 0)) {
      return "لطفاً برای هر سه ضلع، عددی مثبت و معتبر وارد کنید.";
    }
    if (values.some(v => v < MIN_SIDE || v > MAX_SIDE)) {
      return "برای پایداری محاسبات، طول هر ضلع باید بین ۱۰⁻⁷⁵ و ۱۰⁷⁵ باشد.";
    }
    const [x, y, z] = [...values].sort((m, n) => m - n);
    // مقایسه نرمال‌شده از سرریز و خطای جمع اعداد بسیار بزرگ جلوگیری می‌کند.
    const nx = x / z, ny = y / z;
    if (!(nx + ny > 1)) return "با این سه عدد مثلث تشکیل نمی‌شود؛ مجموع طول هر دو ضلع باید از ضلع سوم بزرگ‌تر باشد.";
    return "";
  }

  function classify(a, b, c) {
    const sides = [a, b, c].sort((x, y) => x - y);
    const scale = sides[2];
    const [x, y, z] = sides.map(v => v / scale);
    const tol = 1e-10;
    let angle = "حادّالزاویه";
    const relation = x*x + y*y - z*z;
    if (Math.abs(relation) <= tol * Math.max(1, z*z)) angle = "قائم‌الزاویه";
    else if (relation < 0) angle = "منفرجه‌الزاویه";

    const equal = (u, v) => Math.abs(u-v) <= tol * Math.max(1, Math.abs(u), Math.abs(v));
    let side = "مختلف‌الاضلاع";
    if (equal(a,b) && equal(b,c)) side = "متساوی‌الاضلاع";
    else if (equal(a,b) || equal(b,c) || equal(a,c)) side = "متساوی‌الساقین";
    return `${side} • ${angle}`;
  }

  // فرمول بازآرایی‌شده هرون (Kahan) برای مثلث‌های باریک پایدارتر است.
  function calculateGeometry(a, b, c) {
    const [x, y, z] = [a,b,c].sort((m,n) => n-m);
    const scale = z;
    const X=x/scale, Y=y/scale, Z=1;
    const factors = [
      X + (Y + Z),
      Z - (X - Y),
      Z + (X - Y),
      X + (Y - Z)
    ];
    const product = factors.reduce((p,v) => p*v, 1);
    const normalizedArea = 0.25 * Math.sqrt(Math.max(0, product));
    const area = normalizedArea * scale * scale;
    const s = (a/2 + b/2 + c/2);
    const radicand = (s/scale) * (s/scale-a/scale) *
                     (s/scale-b/scale) * (s/scale-c/scale);
    return { s, area, normalizedArea, scale, radicand, factors };
  }

  function simplifyRadical(n) {
    if (!Number.isSafeInteger(n) || n <= 0 || n > 1e8) return null;
    let outside = 1, inside = n;
    for (let k = Math.floor(Math.sqrt(n)); k >= 2; k--) {
      const square = k*k;
      if (inside % square === 0) {
        outside = k;
        inside = inside / square;
        break;
      }
    }
    return { outside, inside };
  }

  function exactAreaText(result) {
    // فقط رادیکاندهای صحیحِ امن را دقیق ساده می‌کنیم؛ از گرد کردن برای ادعای مقدار دقیق استفاده نمی‌شود.
    const approxRad = result.area * result.area;
    const nearest = Math.round(approxRad);
    const close = Math.abs(approxRad-nearest) <= 1e-10 * Math.max(1, approxRad);
    const simplified = close ? simplifyRadical(nearest) : null;
    if (!simplified) return `≈ ${fmt(result.area)}`;
    if (simplified.inside === 1) return `${fmt(simplified.outside)}`;
    if (simplified.outside === 1) return `√${persianDigits(simplified.inside)} ≈ ${fmt(result.area)}`;
    return `${persianDigits(simplified.outside)}√${persianDigits(simplified.inside)} ≈ ${fmt(result.area)}`;
  }

  function svgElement(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)));
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function drawTriangle(a,b,c) {
    const svg = $("triangleSvg");
    svg.replaceChildren();
    const scale = Math.max(a,b,c);
    const A=a/scale, B=b/scale, C=c/scale;
    // ضلع c در پایین؛ ضلع b در سمت چپ و ضلع a در سمت راست
    const px = (B*B + C*C - A*A) / (2*C);
    const py = Math.sqrt(Math.max(0, B*B - px*px));
    const raw = [{x:0,y:0},{x:C,y:0},{x:px,y:py}];
    const minX=Math.min(...raw.map(p=>p.x)), maxX=Math.max(...raw.map(p=>p.x));
    const minY=Math.min(...raw.map(p=>p.y)), maxY=Math.max(...raw.map(p=>p.y));
    const w=maxX-minX || 1, h=maxY-minY || 1;
    const padX=48, padY=34, availW=224, availH=152;
    const factor=Math.min(availW/w, availH/h);
    const ox=padX+(availW-w*factor)/2-minX*factor;
    const oy=184-(padY+(availH-h*factor)/2);
    const pts=raw.map(p=>({x:ox+p.x*factor,y:oy-p.y*factor}));
    const pointString=pts.map(p=>`${p.x},${p.y}`).join(" ");
    svg.append(svgElement("polygon",{points:pointString,fill:"#dbeafe",stroke:"#1d4ed8","stroke-width":2.5,"stroke-linejoin":"round"}));
    pts.forEach(p=>svg.append(svgElement("circle",{cx:p.x,cy:p.y,r:3.5,fill:"#1e3a8a"})));
    const labels = [
      {x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2+18,t:`c = ${fmt(c)}`},
      {x:(pts[0].x+pts[2].x)/2-18,y:(pts[0].y+pts[2].y)/2-5,t:`b = ${fmt(b)}`},
      {x:(pts[1].x+pts[2].x)/2+18,y:(pts[1].y+pts[2].y)/2-5,t:`a = ${fmt(a)}`}
    ];
    labels.forEach(l=>svg.append(svgElement("text",{x:l.x,y:l.y,"text-anchor":"middle","font-size":11,"font-weight":700,fill:"#0f172a"},l.t)));
  }

  function addStep(number, title, description, lines) {
    const card=document.createElement("section");
    card.className="step-card";
    const head=document.createElement("div"); head.className="step-header";
    const badge=document.createElement("span"); badge.className="step-badge"; badge.textContent=persianDigits(number);
    const heading=document.createElement("span"); heading.textContent=title;
    head.append(badge,heading);
    const desc=document.createElement("p"); desc.className="step-desc"; desc.textContent=description;
    card.append(head,desc);
    lines.forEach((line,i)=>{
      const div=document.createElement("div");
      div.className="math-line"+(i===lines.length-1?" highlight":"");
      div.textContent=line;
      card.append(div);
    });
    $("stepsContainer").append(card);
  }

  function render(a,b,c,result) {
    $("summaryS").textContent=`s = ${fmt(result.s)}`;
    $("summaryArea").textContent=`A = ${exactAreaText(result)}`;
    $("triangleType").textContent=classify(a,b,c);
    drawTriangle(a,b,c);
    $("stepsContainer").replaceChildren();

    const [x,y,z]=[a,b,c].sort((m,n)=>m-n);
    addStep(1,"بررسی شرط تشکیل مثلث","مجموع طول هر دو ضلع باید از ضلع سوم بزرگ‌تر باشد.",[
      `${fmt(a)} + ${fmt(b)} > ${fmt(c)}`,
      `${fmt(a)} + ${fmt(c)} > ${fmt(b)}`,
      `${fmt(b)} + ${fmt(c)} > ${fmt(a)}`
    ]);
    addStep(2,"محاسبه نصف محیط مثلث (s)","سه ضلع را جمع می‌کنیم و حاصل را بر ۲ تقسیم می‌کنیم.",[
      "s = (a + b + c) ÷ 2",
      `s = (${fmt(a)} + ${fmt(b)} + ${fmt(c)}) ÷ 2 = ${fmt(result.s)}`
    ]);
    addStep(3,"محاسبه تفاضل نصف محیط از هر ضلع","مقدار s را از هر ضلع کم می‌کنیم.",[
      `s − a = ${fmt(result.s)} − ${fmt(a)} = ${fmt(result.s-a)}`,
      `s − b = ${fmt(result.s)} − ${fmt(b)} = ${fmt(result.s-b)}`,
      `s − c = ${fmt(result.s)} − ${fmt(c)} = ${fmt(result.s-c)}`
    ]);
    addStep(4,"جایگذاری در فرمول قضیه هرون","مقادیر به‌دست‌آمده را در فرمول مساحت قرار می‌دهیم.",[
      "A = √[s × (s − a) × (s − b) × (s − c)]",
      `A ≈ ${fmt(result.area)}`
    ]);
    $("resultArea").hidden=false;
  }

  function calculate() {
    const values=readSides();
    const error=validateSides(values);
    if(error){showError(error);return;}
    hideError();
    const [a,b,c]=values;
    const result=calculateGeometry(a,b,c);
    if(!Number.isFinite(result.area) || !Number.isFinite(result.s)){
      showError("نتیجه خارج از محدوده قابل نمایش مرورگر است. لطفاً اعداد کوچک‌تری وارد کنید.");
      return;
    }
    render(a,b,c,result);
  }

  function clearForm() {
    fields.forEach(id=>$(id).value="");
    hideError();
    $("resultArea").hidden=true;
    $("triangleSvg").replaceChildren();
    $("stepsContainer").replaceChildren();
    $("sideA").focus();
  }

  $("calculateBtn").addEventListener("click",calculate);
  $("clearBtn").addEventListener("click",clearForm);
  document.querySelectorAll("[data-example]").forEach(button=>{
    button.addEventListener("click",()=>{
      const values=button.dataset.example.split(",");
      fields.forEach((id,index)=>$(id).value=values[index]);
      calculate();
    });
  });
  fields.forEach(id=>$(id).addEventListener("keydown",event=>{
    if(event.key==="Enter") calculate();
  }));
  calculate();
})();