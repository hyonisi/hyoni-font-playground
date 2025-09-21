import React, { useEffect, useMemo, useState } from "react";
import opentype from "opentype.js";

function classNames(...args) {
  return args.filter(Boolean).join(" ");
}

function formatFeatureSettings(feats) {
  const parts = [];
  for (const [tag, value] of Object.entries(feats)) {
    if (typeof value === "boolean") {
      if (value) parts.push(`"${tag}" on`);
    } else if (typeof value === "number") {
      if (!Number.isNaN(value)) parts.push(`"${tag}" ${value}`);
    }
  }
  return parts.join(", ");
}

function formatVariationSettings(axes) {
  return axes.map(ax => `"${ax.tag}" ${ax.value}`).join(", ");
}

function bytesToReadable(bytes) {
  if (!bytes) return "";
  const units = ["B","KB","MB","GB"]; let i=0; let v=bytes;
  while (v > 1024 && i < units.length-1) { v/=1024; i++; }
  return `${v.toFixed(1)} ${units[i]}`;
}

function genId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

const SAMPLES = [
  { label: "A–Z / 0–9", text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789" },
  { label: "Korean Pangram", text: "키스의 고유조건은 입술끼리 만나야 되고 특별한 요령은 필요치 않다." },
  { label: "English Pangram", text: "The quick brown fox jumps over a lazy dog." },
  { label: "Glyph Stress", text: "HHHHHH\nOOOOOO\nSSSSSS\naaaaaa\noooooo\nsssss" },
  { label: "Your own…", text: "여기에 글을 입력하세요. Type here." },
];

export default function FontPlayground() {
  const [fonts, setFonts] = useState([]);
  const [currentFontId, setCurrentFontId] = useState(null);

  const [text, setText] = useState(SAMPLES[2].text);
  const [fontSize, setFontSize] = useState(64);
  const [lineHeight, setLineHeight] = useState(1.2);
  const [letterSpacing, setLetterSpacing] = useState(0);
  const [textAlign, setTextAlign] = useState("left");
  const [direction, setDirection] = useState("ltr");
  const [background, setBackground] = useState("#ffffff");
  const [color, setColor] = useState("#111111");

  const [features, setFeatures] = useState({ liga: true, calt: true });

  const currentFont = useMemo(() => fonts.find(f => f.id === currentFontId) || null, [fonts, currentFontId]);

  async function handleFiles(files) {
    for (const file of files) {
      const arrayBuf = await file.arrayBuffer();
      let fontObj;
      try {
        fontObj = await opentype.parse(arrayBuf);
      } catch (e) {
        alert(`Failed to parse ${file.name}: ${e.message}`);
        continue;
      }
      const familyName = (fontObj?.names?.fontFamily?.en || fontObj?.names?.fontFamily?.ko || file.name).trim();
      const styleName = (fontObj?.names?.fontSubfamily?.en || "Regular").trim();
      const displayFamily = `${familyName}`;
      const uniqueFamily = `${familyName}__${Math.random().toString(36).slice(2,7)}`;

      const axes = [];
      try {
        if (fontObj.tables?.fvar?.axes?.length) {
          for (const ax of fontObj.tables.fvar.axes) {
            axes.push({
              tag: ax.tag,
              min: ax.minValue,
              max: ax.maxValue,
              default: ax.defaultValue,
              value: ax.defaultValue,
            });
          }
        }
      } catch {}

      const commonFeatureTags = [
        "liga", "calt", "kern", "dlig", "hlig", "rlig", "salt",
        "ss01","ss02","ss03","ss04","ss05","ss06","ss07","ss08","ss09","ss10",
        "ss11","ss12","ss13","ss14","ss15","ss16","ss17","ss18","ss19","ss20",
        "tnum","onum","pnum","lnum","smcp","c2sc","subs","sups","cv01","cv02","cv03","cv04","cv05","cv06","cv07","cv08","cv09","cv10"
      ];
      const availableFeatures = new Set();
      try {
        const gsub = fontObj.tables?.gsub;
        if (gsub?.features?.length) {
          for (const ft of gsub.features) {
            const tag = ft.tag;
            if (commonFeatureTags.includes(tag)) availableFeatures.add(tag);
          }
        }
      } catch {}

      try {
        const face = new FontFace(uniqueFamily, arrayBuf);
        await face.load();
        if (document.fonts && document.fonts.add) {
          document.fonts.add(face);
        }
      } catch (e) {
        alert(`Failed to load ${file.name} into the browser: ${e.message}`);
        continue;
      }

      const id = genId();
      const fontMeta = {
        id,
        name: `${displayFamily} ${styleName}`,
        family: uniqueFamily,
        displayFamily,
        fileName: file.name,
        bufferSize: arrayBuf.byteLength,
        axes,
        features: Array.from(availableFeatures),
      };
      setFonts(prev => [...prev, fontMeta]);
      setCurrentFontId(prev => prev ?? id);
    }
  }

  function updateAxis(tag, value) {
    if (!currentFont) return;
    setFonts(prev => prev.map(f => {
      if (f.id !== currentFont.id) return f;
      return {
        ...f,
        axes: f.axes.map(ax => ax.tag === tag ? { ...ax, value } : ax),
      };
    }));
  }

  function toggleFeature(tag) {
    setFeatures(prev => ({ ...prev, [tag]: !prev[tag] }));
  }

  const cssFeatureSettings = useMemo(() => formatFeatureSettings(features), [features]);
  const cssVariationSettings = useMemo(() => currentFont ? formatVariationSettings(currentFont.axes) : "", [currentFont]);

  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === "[" ) setFontSize(v => Math.max(6, Math.round((v-2)*10)/10));
      if (e.key === "]" ) setFontSize(v => Math.round((v+2)*10)/10);
      if (e.key === "-" ) setLetterSpacing(v => Math.round((v-0.01)*100)/100);
      if (e.key === "=" ) setLetterSpacing(v => Math.round((v+0.01)*100)/100);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen w-full bg-neutral-50 text-neutral-900">
      <header className="sticky top-0 z-40 border-b bg-white/70 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-3">
          <div className="size-8 rounded-2xl bg-black text-white flex items-center justify-center font-bold">Hy</div>
          <div className="font-semibold">Web Font Playground</div>
          <div className="ml-auto flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-neutral-50">
              <input type="file" accept=".woff2,.woff,.ttf,.otf" multiple className="hidden" onChange={(e) => e.currentTarget.files && handleFiles(e.currentTarget.files)} />
              <span>+ Upload Fonts</span>
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 px-4 py-6">
        <aside className="space-y-6">
          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">Loaded Fonts</h2>
            {fonts.length === 0 ? (
              <p className="text-sm text-neutral-500">Upload your .woff2 / .ttf / .otf to start.</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-auto pr-2">
                {fonts.map(f => (
                  <li key={f.id} className={classNames("flex items-center justify-between rounded-xl border px-3 py-2", currentFontId===f.id?"border-black bg-neutral-50":"hover:bg-neutral-50")}
                      onClick={() => setCurrentFontId(f.id)}>
                    <div>
                      <div className="text-sm font-medium">{f.name}</div>
                      <div className="text-xs text-neutral-500">{f.fileName} • {bytesToReadable(f.bufferSize)}</div>
                    </div>
                    <div className="text-[10px] text-neutral-500">family: {f.family}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">Text</h2>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {SAMPLES.map(s => (
                <button key={s.label} onClick={() => setText(s.text)} className="rounded-xl border px-2 py-1.5 text-xs hover:bg-neutral-50">{s.label}</button>
              ))}
            </div>
            <textarea value={text} onChange={e=>setText(e.target.value)} rows={6} className="w-full resize-y rounded-xl border p-3 font-mono text-sm" placeholder="Type your text here..." />
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">Appearance</h2>
            <div className="space-y-3">
              <Control label={`Font size: ${fontSize}px`}>
                <input type="range" min={6} max={256} step={1} value={fontSize} onChange={e=>setFontSize(Number(e.target.value))} className="w-full" />
              </Control>
              <Control label={`Line height: ${lineHeight.toFixed(2)}`}>
                <input type="range" min={0.8} max={2.0} step={0.01} value={lineHeight} onChange={e=>setLineHeight(Number(e.target.value))} className="w-full" />
              </Control>
              <Control label={`Letter spacing: ${letterSpacing.toFixed(2)}em`}>
                <input type="range" min={-0.1} max={0.2} step={0.005} value={letterSpacing} onChange={e=>setLetterSpacing(Number(e.target.value))} className="w-full" />
              </Control>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2 text-sm">
                  <input type="color" value={color} onChange={e=>setColor(e.target.value)} />
                  <span>Text</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <input type="color" value={background} onChange={e=>setBackground(e.target.value)} />
                  <span>Background</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {["left","center","right"].map(al => (
                  <button key={al} onClick={()=>setTextAlign(al)} className={classNames("rounded-xl border px-2 py-1.5 text-xs capitalize", textAlign===al?"border-black bg-neutral-50":"hover:bg-neutral-50")}>{al}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={()=>setDirection(d=>d==="ltr"?"rtl":"ltr")} className="rounded-xl border px-2 py-1.5 text-xs">Direction: {direction.toUpperCase()}</button>
                <button onClick={()=>setText(t=>t.toUpperCase())} className="rounded-xl border px-2 py-1.5 text-xs">UPPERCASE</button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">OpenType Features</h2>
            {currentFont ? (
              <div className="grid grid-cols-3 gap-2">
                {Array.from(new Set(["liga","calt",...(currentFont.features||[])])).map(tag => (
                  <label key={tag} className="flex items-center gap-2 rounded-xl border px-2 py-1.5 text-xs">
                    <input type="checkbox" checked={!!features[tag]} onChange={()=>toggleFeature(tag)} />
                    <span className="font-mono">{tag}</span>
                  </label>
                ))}
              </div>
            ) : <p className="text-sm text-neutral-500">Upload a font to see its features.</p>}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">Variable Axes</h2>
            {currentFont?.axes?.length ? (
              <div className="space-y-3">
                {currentFont.axes.map(ax => (
                  <div key={ax.tag} className="rounded-xl border p-3">
                    <div className="mb-1 flex items-center justify-between text-xs text-neutral-600">
                      <span className="font-mono">{ax.tag}</span>
                      <span>{ax.value}</span>
                    </div>
                    <input type="range" min={ax.min} max={ax.max} step={ax.tag==="wght"?1:0.01} value={ax.value} onChange={e=>updateAxis(ax.tag, Number(e.target.value))} className="w-full" />
                    <div className="mt-1 text-[10px] text-neutral-500">min {ax.min} • default {ax.default} • max {ax.max}</div>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-neutral-500">No variation axes detected.</p>}
          </section>

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-neutral-600">Dev · Tests</h2>
            <TestPanel />
          </section>
        </aside>

        <section className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
            <span className="rounded-full border px-2 py-0.5">font: {currentFont? currentFont.displayFamily : "(system)"}</span>
            <span className="rounded-full border px-2 py-0.5">size: {fontSize}px</span>
            <span className="rounded-full border px-2 py-0.5">lh: {lineHeight}</span>
            <span className="rounded-full border px-2 py-0.5">track: {letterSpacing}em</span>
            <span className="rounded-full border px-2 py-0.5">features: <code>{cssFeatureSettings || "(none)"}</code></span>
            {currentFont?.axes?.length ? (
              <span className="rounded-full border px-2 py-0.5">variations: <code>{cssVariationSettings}</code></span>
            ) : null}
          </div>

          <div
            dir={direction}
            className="min-h-[60vh] rounded-xl p-6 shadow-inner"
            style={{
              background,
              color,
              fontFamily: currentFont ? `'${currentFont.family}', ${quoteIfNeeded(currentFont.displayFamily)}, system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif` : `system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif`,
              fontSize: `${fontSize}px`,
              lineHeight,
              letterSpacing: `${letterSpacing}em`,
              textAlign,
              fontFeatureSettings: cssFeatureSettings || "normal",
              fontVariationSettings: currentFont?.axes?.length ? cssVariationSettings : undefined,
            }}
            contentEditable
            suppressContentEditableWarning
            onInput={(e) => setText(e.currentTarget.innerText)}
          >
            {text}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <button onClick={()=>navigator.clipboard.writeText(cssSnippet(currentFont, {fontSize, lineHeight, letterSpacing, cssFeatureSettings, cssVariationSettings}))} className="rounded-xl border px-3 py-1.5 hover:bg-neutral-50">Copy CSS</button>
            <button onClick={()=>exportSettingsJSON(currentFont, {fontSize, lineHeight, letterSpacing, textAlign, direction, background, color, features, axes: currentFont?.axes||[]})} className="rounded-xl border px-3 py-1.5 hover:bg-neutral-50">Export Settings (.json)</button>
            <span className="text-neutral-500">Tip: [ and ] adjust size, - and = adjust tracking</span>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-10 text-center text-xs text-neutral-500">
        Built for Hyoni · Supports WOFF2/TTF/OTF, OpenType features & variable axes. Load COLRv1 color fonts too (browser support required).
      </footer>
    </div>
  );
}

function Control({ label, children }) {
  return (
    <div>
      <div className="mb-1 text-xs text-neutral-600">{label}</div>
      {children}
    </div>
  );
}

function quoteIfNeeded(name) {
  return /\s/.test(name) ? `'${name}'` : name;
}

function cssSnippet(font, {fontSize, lineHeight, letterSpacing, cssFeatureSettings, cssVariationSettings}) {
  const fam = font ? `'${font.family}', ${quoteIfNeeded(font.displayFamily)}, system-ui, sans-serif` : 'system-ui, sans-serif';
  return `/* Paste into your CSS */
.preview {
  font-family: ${fam};
  font-size: ${fontSize}px;
  line-height: ${lineHeight};
  letter-spacing: ${letterSpacing}em;
  font-feature-settings: ${cssFeatureSettings || 'normal'};
  ${cssVariationSettings ? `font-variation-settings: ${cssVariationSettings};` : ''}
}`;
}

// Fix: delay revoke to avoid sandbox race conditions
function exportSettingsJSON(font, payload) {
  const blob = new Blob([JSON.stringify({ font: font?{name:font.name,family:font.family,axes:font.axes}:null, settings: payload }, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `font-playground-settings.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch {}
  }, 1500);
}

// Minimal tests
function TestPanel() {
  const [results, setResults] = useState([]);

  function runTests() {
    const r = [];
    function assertEqual(actual, expected, name) {
      const pass = actual === expected;
      r.push({ name, pass, actual, expected });
    }
    function assertTrue(value, name) {
      const pass = !!value;
      r.push({ name, pass, actual: value, expected: true });
    }
    try {
      assertEqual(
        formatFeatureSettings({ liga: true, ss01: 1, calt: false }),
        '"liga" on, "ss01" 1',
        'formatFeatureSettings: boolean+number'
      );
      assertEqual(
        formatFeatureSettings({ calt: true }),
        '"calt" on',
        'formatFeatureSettings: single boolean'
      );
      assertEqual(
        formatVariationSettings([{tag:'wght', value:700},{tag:'opsz', value:14}]),
        '"wght" 700, "opsz" 14',
        'formatVariationSettings: two axes'
      );
      assertEqual(bytesToReadable(1536), '1.5 KB', 'bytesToReadable: 1536B');
      assertEqual(quoteIfNeeded('Family Name'), "'Family Name'", 'quoteIfNeeded: spaced');
      assertEqual(quoteIfNeeded('Mono'), 'Mono', 'quoteIfNeeded: single word');

      const css = cssSnippet(null, {fontSize:16, lineHeight:1.4, letterSpacing:0, cssFeatureSettings:'normal', cssVariationSettings:''});
      assertTrue(css.includes('font-family: system-ui, sans-serif'), 'cssSnippet: default family');

      let threw = false;
      try {
        exportSettingsJSON(null, {foo: 'bar'});
      } catch (e) {
        threw = true;
      }
      assertEqual(threw, false, 'exportSettingsJSON: no throw');
    } catch (e) {
      r.push({ name: 'Unexpected error running tests', pass: false, actual: String(e), expected: 'no error' });
    }
    setResults(r);
  }

  return (
    <div>
      <button onClick={runTests} className="rounded-xl border px-3 py-1.5 text-xs hover:bg-neutral-50">Run Tests</button>
      <ul className="mt-3 space-y-1 text-xs">
        {results.map((t, i) => (
          <li key={i} className={t.pass?"text-green-700":"text-red-700"}>
            <span className="font-medium">{t.pass ? 'PASS' : 'FAIL'}</span> – {t.name}
            {!t.pass && (
              <span className="block text-neutral-500">expected: {String(t.expected)} | actual: {String(t.actual)}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
