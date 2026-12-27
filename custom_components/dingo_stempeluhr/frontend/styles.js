export const CSS = `
:host {
  --grund:#0c0d0f; --karte:#17181b; --karte2:#202227; --rand:rgba(255,255,255,.07);
  --text:#f1f1ef; --text2:#a3a5ab; --linie:#2d3036;
  --gold:#f0b94d; --plus:#7fd1ae; --minus:#f0906f; --arbeit:#338ced; --gut:#d28e05; --ein:#7fd1ae; --aus:#7fb8e6;
  display:block; container-type:inline-size; min-height:100vh; min-height:100dvh; background:var(--grund); color:var(--text);
  font:400 15px/1.45 Roboto,"Segoe UI",system-ui,sans-serif; color-scheme:dark;
  -webkit-tap-highlight-color:transparent;
}
*,*::before,*::after { box-sizing:border-box; }
h1,h2,h3,p,dl,dd { margin:0; }
button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; touch-action:manipulation; }
:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
svg.i { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; display:block; }
.huelle { max-width:1180px; margin:0 auto;
  padding:calc(14px + var(--safe-area-inset-top,env(safe-area-inset-top,0px))) 16px calc(40px + env(safe-area-inset-bottom,0px)); }

.kopf { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; margin-bottom:16px; }
.tabs { display:flex; gap:2px; background:var(--karte); border:1px solid var(--rand); border-radius:22px; padding:4px; }
.tabs button { padding:8px 16px; min-height:40px; border-radius:18px; color:var(--text2); white-space:nowrap; }
.tabs button[aria-current],.tabs button[aria-pressed=true] { background:#f1f1ef; color:#111; font-weight:500; }
.jobwahl { position:relative; margin-left:auto; min-width:0; }
.job { display:flex; align-items:center; gap:12px; min-height:48px; width:100%; padding:6px 14px 6px 16px; border:1px solid var(--rand); border-radius:20px; background:var(--karte); text-align:left; line-height:1.25; }
.job span { flex:1; min-width:0; overflow-wrap:anywhere; } .job small { display:block; color:var(--text2); font-size:12px; } .job svg { color:var(--text2); flex:none; }
.jobliste { position:absolute; z-index:5; top:calc(100% + 6px); right:0; min-width:max(100%,250px); max-height:60vh; overflow-y:auto; padding:5px; background:#202227; border:1px solid #3b3e46; border-radius:20px; box-shadow:0 14px 40px rgba(0,0,0,.6); }
.jobliste h3 { margin:0; padding:10px 16px 4px; font-size:13px; font-weight:600; color:var(--gold); }
.jobliste .job { background:none; border-color:transparent; border-radius:15px; } .jobliste .job[aria-pressed=true] { background:rgba(255,255,255,.07); } .jobliste .job:hover { background:rgba(255,255,255,.05); }
.punkt { width:10px; height:10px; border-radius:50%; background:var(--aus); flex:none; } .punkt.ein { background:var(--ein); }
.paar { display:flex; flex-wrap:wrap; gap:8px; }

.hero { border:1px solid var(--rand); border-radius:24px; padding:26px 28px; display:flex; align-items:center; justify-content:space-between; gap:24px;
  background:radial-gradient(circle at 18% 28%,rgba(255,255,255,.35) 0 1px,transparent 1.5px) 0 0/97px 83px,
             radial-gradient(circle at 70% 60%,rgba(255,255,255,.22) 0 1px,transparent 1.5px) 0 0/61px 71px,
             linear-gradient(120deg,#1c2736,#141a23 70%); }
.hero h1 { font-weight:300; font-size:clamp(30px,5vw,46px); line-height:1.1; letter-spacing:-.01em; }
.hero p { color:#b9c1cc; margin-top:6px; }
.uhr { font-weight:200; font-size:clamp(58px,11vw,104px); line-height:1; margin-top:18px; font-variant-numeric:tabular-nums; letter-spacing:-.03em; }
.uhr small { font-size:16px; font-weight:400; letter-spacing:0; color:#b9c1cc; margin-left:8px; }
.stempel { flex:none; width:168px; height:168px; border-radius:50%; font-weight:500; font-size:19px; color:var(--aus);
  background:radial-gradient(circle,color-mix(in srgb,currentColor 22%,#16171a),#16171a 70%); box-shadow:inset 0 0 0 3px currentColor,0 0 0 7px color-mix(in srgb,currentColor 10%,transparent);
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; transition:transform .12s; }
.stempel svg { width:38px; height:38px; }
.stempel.ein { color:var(--ein); }
/* Eingestempelt pulsiert der Knopf. --puls hält den Takt, wenn die Seite neu gezeichnet wird. */
.stempel.ein { position:relative; animation:puls 2.4s ease-in-out var(--puls,0s) infinite; }
.stempel.ein::after { content:""; position:absolute; inset:0; border-radius:50%; border:3px solid currentColor; pointer-events:none; animation:welle 2.4s ease-out var(--puls,0s) infinite; }
@keyframes puls { 50% { scale:1.035; } }
@keyframes welle { from { transform:scale(1); opacity:.6; } 80%,to { transform:scale(1.2); opacity:0; } }
.stempel:active { transform:scale(.96); }
.stempel:disabled { opacity:.5; }

h2 { font-size:18px; font-weight:500; }
.abschnitt { display:flex; align-items:center; flex-wrap:wrap; gap:8px 12px; margin:28px 0 12px; }
.abschnitt .re { margin-left:auto; }
.gitter { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr)); gap:12px; }
.gitter.breit { grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr)); align-items:start; }
.karte { background:var(--karte); border:1px solid var(--rand); border-radius:22px; padding:18px 20px; min-width:0; }
.karte h3 { font-size:14px; font-weight:500; color:var(--text2); }
.gross { font-size:34px; font-weight:300; line-height:1.2; margin-top:4px; font-variant-numeric:tabular-nums; }
.gross small { font-size:14px; color:var(--text2); font-weight:400; }
.neben { color:var(--text2); font-size:14px; margin-top:4px; }
.plus { color:var(--plus); } .minus { color:var(--minus); }
.balken { height:6px; border-radius:3px; background:#1d3246; margin-top:14px; overflow:hidden; }
.balken i { display:block; height:100%; border-radius:3px; background:var(--arbeit); }
.hinweis { border:1px solid rgba(240,185,77,.35); background:#241f14; border-radius:18px; padding:13px 18px; margin-top:12px; display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; justify-content:space-between; }

.liste { display:flex; flex-direction:column; }
.zeile { display:flex; align-items:center; gap:14px; width:100%; min-height:52px; padding:10px 0; border-top:1px solid var(--linie); text-align:left; }
.zeile:first-child { border-top:0; }
.zeile .mitte { flex:1; min-width:0; overflow-wrap:anywhere; }
.zeile small { display:block; color:var(--text2); font-size:13px; }
.zeile .re { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
button.zeile:hover .mitte { text-decoration:underline; text-underline-offset:3px; }

.knopf { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:44px; padding:8px 18px; border-radius:22px; background:var(--karte2); border:1px solid var(--rand); white-space:nowrap; }
.knopf:hover { background:#2a2d33; }
.knopf.haupt { background:var(--gold); color:#1a1404; font-weight:500; border-color:transparent; }
.knopf.weg { color:var(--minus); }
.knopf.rund { width:44px; padding:0; }
.wahl { display:flex; align-items:center; gap:6px; }
.wahl b { font-weight:500; min-width:150px; text-align:center; font-size:17px; }

.legende { display:flex; flex-wrap:wrap; gap:6px 18px; color:var(--text2); font-size:13px; margin-bottom:18px; }
.legende span { display:flex; align-items:center; gap:7px; }
.legende i { width:11px; height:11px; border-radius:3px; }
.legende i.strich { height:0; width:18px; border-radius:0; border-top:2px dashed var(--text2); }
.plot { position:relative; height:200px; margin:0 0 24px 38px; }
.raster { position:absolute; left:0; right:0; border-top:1px solid var(--linie); }
.raster span { position:absolute; right:100%; top:-9px; margin-right:8px; font-size:12px; color:var(--text2); white-space:nowrap; }
.saeulen { position:absolute; inset:0; display:flex; }
.saeule { position:relative; flex:1; min-width:0; height:100%; }
.saeule .st { position:absolute; bottom:0; left:50%; transform:translateX(-50%); width:min(24px,72%); height:100%; display:flex; flex-direction:column; justify-content:flex-end; gap:2px; }
.saeule .st i { display:block; min-height:2px; } .saeule .st i:first-child { border-radius:4px 4px 0 0; }
.saeule .soll { position:absolute; left:0; right:0; border-top:1.5px dashed var(--text2); }
.saeule .xl { position:absolute; top:100%; left:50%; transform:translateX(-50%); padding-top:5px; font-size:12px; color:var(--text2); white-space:nowrap; }
.saeule:hover,.saeule:focus-visible { background:rgba(255,255,255,.05); }
.tip { display:none; position:absolute; bottom:calc(100% - 26px); left:50%; transform:translateX(-50%); z-index:3; background:#2c2f36; border-radius:12px; padding:9px 13px; font-size:13px; text-align:left; white-space:nowrap; box-shadow:0 6px 20px rgba(0,0,0,.5); pointer-events:none; }
.saeule:hover .tip,.saeule:focus-visible .tip { display:block; }
.saeule.li .tip { left:0; transform:none; } .saeule.r .tip { left:auto; right:0; transform:none; }

table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; }
th { text-align:right; font-weight:400; font-size:13px; color:var(--text2); padding:4px 8px 10px; }
td { text-align:right; padding:9px 8px; border-top:1px solid var(--linie); vertical-align:top; }
th:first-child,td:first-child { text-align:left; padding-left:0; white-space:nowrap; } th:last-child,td:last-child { padding-right:0; }
th.l,td.l { text-align:left; }
td small { display:block; color:var(--text2); font-size:13px; }
tbody tr[data-act] { cursor:pointer; } tbody tr[data-act]:hover td { background:rgba(255,255,255,.035); }
tr.frei td { color:#85878e; }
tr.heute td:first-child { color:var(--gold); }
tr.kw td { background:#1e2025; font-weight:500; padding-top:7px; padding-bottom:7px; } tr.kw td:first-child { padding-left:10px; border-radius:10px 0 0 10px; } tr.kw td:last-child { padding-right:10px; border-radius:0 10px 10px 0; }
tfoot td { border-top:2px solid #4a4d55; font-weight:500; }
.link { text-align:left; } .link:hover { text-decoration:underline; }
.schmal { display:none; }

dialog { width:min(520px,calc(100vw - 20px)); max-height:calc(100dvh - 24px); overflow:auto; overscroll-behavior:contain; border:1px solid var(--rand); border-radius:24px; background:var(--karte); color:var(--text); padding:22px; }
dialog::backdrop { background:rgba(0,0,0,.65); }
dialog h2 { font-size:21px; font-weight:400; margin-bottom:16px; }
form { display:grid; gap:15px; }
label,.feld { display:grid; gap:5px; font-size:14px; color:var(--text2); min-width:0; }
input:not([type=checkbox]),select { font:inherit; font-size:16px; color:var(--text); background:var(--karte2); border:1px solid #3b3e46; border-radius:12px; padding:9px 12px; min-height:46px; width:100%; min-width:0; }
input[type=checkbox],input[type=radio] { width:20px; height:20px; accent-color:var(--gold); margin:0; flex:none; }
.zwei { display:grid; grid-template-columns:1fr 1fr; gap:12px; align-items:end; }
.haken { display:flex; align-items:center; gap:11px; color:var(--text); font-size:15px; min-height:32px; }
.hilfe { font-size:13px; color:var(--text2); }
.wtage { display:flex; gap:6px; }
.wtage label { flex:1; position:relative; } .wtage input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
.wtage span { display:grid; place-items:center; height:44px; border-radius:12px; background:var(--karte2); border:1px solid #3b3e46; color:var(--text2); }
.wtage input:checked + span { background:var(--gold); color:#1a1404; border-color:transparent; font-weight:500; }
.wtage input:focus-visible + span { outline:2px solid var(--gold); outline-offset:2px; }
.pregel { display:grid; grid-template-columns:minmax(74px,.9fr) 1fr 1fr 44px; gap:8px; align-items:center; }
.pkopf { color:var(--text2); font-size:13px; }
.vorschau:empty { display:none; }
.vorschau { background:var(--karte2); border-radius:12px; padding:11px 14px; }
.fehler { color:var(--minus); } .fehler:empty { display:none; }
.fuss { display:flex; flex-wrap:wrap; gap:10px; justify-content:flex-end; margin-top:4px; } .fuss .weg { margin-right:auto; }
.leer { color:var(--text2); padding:8px 0; }
.start { max-width:560px; margin:8vh auto 0; text-align:center; } .start h1 { font-weight:300; font-size:36px; } .start p { color:var(--text2); margin:12px 0 24px; }

@container (max-width:700px) {
  .huelle { padding-left:12px; padding-right:12px; }
  .knopf.zurueck { width:44px; padding:0; } .zurueck span { display:none; }
  .kopf .tabs { order:3; width:100%; } .tabs.haupt button { flex:1; padding:8px 6px; }
  .jobwahl { margin-left:0; flex:1; } .jobliste { left:0; right:0; }
  .hero { flex-direction:column; align-items:stretch; padding:22px; text-align:center; }
  .stempel { margin:0 auto; }
  .karte { padding:16px; }
  .breit-nur { display:none; } .schmal { display:block; }
  .wahl { width:100%; justify-content:space-between; } .wahl b { min-width:0; }
  .plot { margin-left:30px; }
}
@media (prefers-reduced-motion:reduce) { *,*::after { transition:none !important; animation:none !important; } .stempel.ein::after { display:none; } }
`;
