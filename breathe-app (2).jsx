import { useState, useEffect, useRef, useCallback } from "react";

/* ─── TOKENS ──────────────────────────────────────── */
const C = {
  bg:        "#f0ede8",
  card:      "#ffffff",
  cardTrans: "rgba(255,255,255,0.88)",
  border:    "rgba(0,0,0,0.07)",
  shadow:    "0 2px 12px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.05)",
  shadowLg:  "0 6px 24px rgba(0,0,0,0.10), 0 2px 6px rgba(0,0,0,0.06)",
  sky:       "#5bb8d4",
  teal:      "#4db8a8",
  warm:      "#e8956d",
  text:      "#1a1a1a",
  textMid:   "#555555",
  textDim:   "#999999",
  tab:       "#5bb8d4",
  inhale:    "#5bb8d4",
  hold:      "#e8956d",
  exhale:    "#7ec8a8",
};

const PP = {
  Inhale: { base:"#5bb8d4", glow:"rgba(91,184,212,0.30)",  text:"#1a1a1a" },
  Hold:   { base:"#e8956d", glow:"rgba(232,149,109,0.30)", text:"#1a1a1a" },
  Exhale: { base:"#7ec8a8", glow:"rgba(126,200,168,0.30)", text:"#1a1a1a" },
};

const TECHNIQUES = [
  { id:"478",      label:"4-7-8",    name:"4-7-8 Breathing",   benefit:"Sleep & Anxiety",
    phases:[{name:"Inhale",duration:4},{name:"Hold",duration:7},{name:"Exhale",duration:8}],
    totalCycle:19 },
  { id:"box",      label:"Box",      name:"Box Breathing",      benefit:"Focus & Control",
    phases:[{name:"Inhale",duration:4},{name:"Hold",duration:4},{name:"Exhale",duration:4},{name:"Hold",duration:4}],
    totalCycle:16 },
  { id:"coherent", label:"Coherent", name:"Coherent Breathing", benefit:"Deep Calm",
    phases:[{name:"Inhale",duration:5},{name:"Exhale",duration:5}],
    totalCycle:10 },
  { id:"46",       label:"4-6",      name:"4-6 Breathing",      benefit:"Stress Relief",
    phases:[{name:"Inhale",duration:4},{name:"Exhale",duration:6}],
    totalCycle:10 },
];

const PA = { 2:[270,90], 3:[270,30,150], 4:[270,0,90,180] };

const fmt   = s => { const m=Math.floor(s/60),r=s%60; return m>0?`${m}m ${r>0?r+"s":""}`:`${r}s`; };
const fmtT  = ts => new Date(ts).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"});
const fmtD  = ts => { const d=new Date(ts),t=new Date(); return d.toDateString()===t.toDateString()?"Today":d.toLocaleDateString("en-US",{month:"short",day:"numeric"}); };
const fmtDT = ts => new Date(ts).toLocaleDateString("en-US",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});

/* ── Phase icon SVGs ── */
const PhaseIcon = ({name,size=18}) => {
  const s = {width:size,height:size,display:"block"};
  if (name==="Inhale") return <svg {...s} viewBox="0 0 24 24" fill="none" stroke={C.textMid} strokeWidth="1.8" strokeLinecap="round"><path d="M3 12h18M3 6c3 0 5 2 9 2s6-2 9-2M3 18c3 0 5-2 9-2s6 2 9 2"/></svg>;
  if (name==="Hold")   return <svg {...s} viewBox="0 0 24 24" fill="none" stroke={C.textMid} strokeWidth="1.8" strokeLinecap="round"><path d="M8 3v4M16 3v4M8 17v4M16 17v4M3 8h4M17 8h4M3 16h4M17 16h4"/></svg>;
  if (name==="Exhale") return <svg {...s} viewBox="0 0 24 24" fill="none" stroke={C.textMid} strokeWidth="1.8" strokeLinecap="round"><path d="M3 8c3 0 5 2 9 2s6-2 9-2M3 16c3 0 5-2 9-2s6 2 9 2M3 12h18"/></svg>;
  return null;
};

/* ══════════════════════════════════════════════════
   HOOK — window height that updates on resize/scroll
   Fixes Android address-bar resize flicker with dvh
══════════════════════════════════════════════════ */
function useWindowHeight() {
  const [h, setH] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = () => setH(window.innerHeight);
    window.addEventListener("resize", onResize);
    // Visual Viewport API — fires on Android keyboard/addressbar change
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", onResize);
    }
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);
  return h;
}

/* ══════════════════════════════════════════════════
   BLOB ORB — fixed container, edge-anchored labels
   Labels sit at the 4 cardinal edges of a fixed
   wrapper. Orb is a fixed circle inside. No math,
   no overlap possible.
══════════════════════════════════════════════════ */
function BlobOrb({ size=260, isActive, isPaused, phase, prog, technique }) {

  /* ── Target scale per phase — CSS transition does ALL the work ──
     We never lerp from prog. We just declare where we want to be,
     and the transition eases there over the phase's own duration.

     Max expansion: 1.12  (12% bigger — subtle, not dramatic)
     Inhale  → grow  to 1.12  over inhale-seconds   (ease-in)
     Hold    → stay  at 1.12  instantly              (no visible transition)
     Exhale  → shrink to 1.00 over exhale-seconds   (ease-out)
     Idle    → rest  at 1.00
  ── */
  const getTarget = () => {
    if (!isActive || isPaused) return 1.00;
    if (phase?.name === "Inhale") return 1.12;
    if (phase?.name === "Hold")   return 1.12;  // stay expanded
    if (phase?.name === "Exhale") return 1.00;
    return 1.00;
  };

  const getTransition = () => {
    if (!isActive || isPaused)    return "transform 0.8s ease-in-out, background 1.2s ease, box-shadow 1.2s ease";
    if (phase?.name === "Inhale") return `transform ${phase.duration}s ease-in, background 0.8s ease, box-shadow 0.8s ease`;
    if (phase?.name === "Hold")   return "transform 0.15s ease, background 0.8s ease, box-shadow 0.8s ease";
    if (phase?.name === "Exhale") return `transform ${phase.duration}s ease-out, background 0.8s ease, box-shadow 0.8s ease`;
    return "transform 0.8s ease-in-out, background 1.2s ease";
  };

  const targetScale  = getTarget();
  const transition   = getTransition();

  const pal      = phase ? PP[phase.name] : null;
  const angles   = PA[technique.phases.length] || PA[2];
  const POSITIONS = { 2:[270,90], 3:[270,30,150], 4:[270,0,90,180] };

  // Map angle to CSS position on the fixed container edge
  const getPosStyle = (angleKey) => {
    // angleKey is degrees: 270=top, 90=bottom, 0=right, 180=left
    const a = angleKey % 360;
    if (a === 270) return { top:0, left:"50%", transform:"translateX(-50%)", textAlign:"center" };
    if (a === 90)  return { bottom:0, left:"50%", transform:"translateX(-50%)", textAlign:"center" };
    if (a === 0)   return { right:0, top:"50%", transform:"translateY(-50%)", textAlign:"center" };
    if (a === 180) return { left:0, top:"50%", transform:"translateY(-50%)", textAlign:"center" };
    // Diagonal — use angle math for 3-phase layout
    const rad = (a * Math.PI) / 180;
    const r = 47; // % from center
    return {
      left: `${50 + Math.cos(rad) * r}%`,
      top:  `${50 + Math.sin(rad) * r}%`,
      transform: "translate(-50%,-50%)",
      textAlign: "center",
    };
  };

  // Orb color by phase
  const orbColor = isActive
    ? phase?.name === "Inhale"
      ? "linear-gradient(145deg,#b8e8f5,#a0d8e8 35%,#8ecfc0 70%,#c8eedc)"
      : phase?.name === "Hold"
      ? "linear-gradient(145deg,#f5d8c0,#e8c0a0 35%,#d4a882 70%,#f0e0cc)"
      : "linear-gradient(145deg,#b8ead4,#9ed8c4 35%,#88c8b0 70%,#c4e8d8)"
    : "linear-gradient(145deg,#c8eaf4,#b0dce8 30%,#98ccd8 60%,#c0e8d8)";

  const blobAnim = isActive && !isPaused
    ? (phase?.name === "Inhale" ? "blobInhale"
      : phase?.name === "Exhale" ? "blobExhale"
      : "blobHold")
    : "blobIdle";

  // Orb fixed diameter = 56% of container, so labels at edges have ~22% gap
  const orbD = Math.round(size * 0.56);

  return (
    <div style={{
      position: "relative",
      width:  size,
      height: size,
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}>

      {/* ── Edge labels — absolutely pinned to container bounds ── */}
      {technique.phases.map((p, i) => {
        const angleList = POSITIONS[technique.phases.length] || POSITIONS[2];
        const angle = angleList[i];
        const posStyle = getPosStyle(angle);
        const isCur = isActive && technique.phases.indexOf(phase) === i;
        return (
          <div key={i} style={{
            position: "absolute",
            ...posStyle,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            lineHeight: 1.2,
            pointerEvents: "none",
            zIndex: 10,
            minWidth: 36,
          }}>
            <span style={{
              fontSize: 10,
              fontWeight: isCur ? 700 : 400,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: isCur ? C.text : C.textDim,
              fontFamily: "Roboto,system-ui,sans-serif",
              transition: "color 0.4s",
            }}>{p.name}</span>
            <span style={{
              fontSize: 13,
              fontWeight: isCur ? 800 : 500,
              color: isCur ? C.text : C.textDim,
              fontFamily: "Roboto,system-ui,sans-serif",
              transition: "color 0.4s",
            }}>{p.duration}s</span>
          </div>
        );
      })}

      {/* ── Central orb — always a perfect circle ── */}
      <div style={{
        width:  orbD,
        height: orbD,
        /* border-radius:50% forces circle regardless of content */
        borderRadius: "50%",
        background: orbColor,
        /* Blob morph applied via border-radius keyframes on a ::before would
           distort the circle, so we animate a wrapper scale instead */
        transform: `scale(${targetScale})`,
        transition: transition,
        /* Subtle shape wobble via separate animation div below */
        boxShadow: isActive
          ? `0 10px 40px ${pal?.glow || "rgba(91,184,212,0.28)"}, 0 3px 12px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.75)`
          : "0 8px 28px rgba(91,184,212,0.18), 0 2px 8px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.75)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        overflow: "hidden",
        flexShrink: 0,
      }}>
        {/* Specular glint */}
        <div style={{
          position: "absolute",
          top: "10%", left: "12%",
          width: "44%", height: "36%",
          borderRadius: "50%",
          background: "radial-gradient(ellipse at 36% 36%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.05) 65%, transparent 100%)",
          pointerEvents: "none",
        }}/>

        {/* Centre text — fixed font sizes so circle never resizes */}
        <div style={{ textAlign: "center", position: "relative", zIndex: 2 }}>
          {isActive ? (
            isPaused ? (
              <span style={{
                fontSize: 11,
                fontWeight: 700,
                color: "rgba(0,0,0,0.45)",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                fontFamily: "Roboto,system-ui,sans-serif",
              }}>Paused</span>
            ) : (
              <>
                <div style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: "rgba(0,0,0,0.50)",
                  letterSpacing: "0.10em",
                  textTransform: "uppercase",
                  fontFamily: "Roboto,system-ui,sans-serif",
                }}>{phase?.name}</div>
                <div style={{
                  /* Fixed px size — never changes, so circle stays round */
                  fontSize: 38,
                  fontWeight: 800,
                  color: "rgba(0,0,0,0.72)",
                  lineHeight: 1,
                  marginTop: 2,
                  fontFamily: "Roboto,system-ui,sans-serif",
                }}>
                  {Math.ceil((1 - prog) * (phase?.duration || 1))}
                </div>
              </>
            )
          ) : (
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              color: "rgba(0,0,0,0.35)",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              fontFamily: "Roboto,system-ui,sans-serif",
            }}>Ready</span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   WEEKLY LINE CHART
══════════════════════════════════════════════════ */
function WeeklyChart({ history }) {
  const days  = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const today = new Date();
  const week  = Array.from({length:7},(_,i) => {
    const d = new Date(today); d.setDate(d.getDate()-(6-i));
    const secs = history.filter(h=>new Date(h.timestamp).toDateString()===d.toDateString()).reduce((a,h)=>a+h.duration,0);
    return { label:days[d.getDay()], secs, isToday:d.toDateString()===today.toDateString() };
  });

  const maxV = Math.max(...week.map(w=>w.secs), 60);
  const W=300, H=110, PL=38, PR=8, PT=14, PB=24;
  const iW=W-PL-PR, iH=H-PT-PB;

  const pts = week.map((w,i)=>({ x:PL+i*(iW/6), y:PT+iH-(w.secs/maxV)*iH, v:w.secs }));

  const smooth = pts.map((p,i,a)=>{
    if (i===0) return `M${p.x},${p.y}`;
    const cp = a[i-1]; const mx=(cp.x+p.x)/2;
    return `C${mx},${cp.y} ${mx},${p.y} ${p.x},${p.y}`;
  }).join(" ");
  const area = smooth+` L${pts[pts.length-1].x},${PT+iH} L${pts[0].x},${PT+iH} Z`;

  const allTime = history.reduce((a,s)=>a+s.duration,0);
  const avgDur  = history.length ? Math.round(allTime/history.length) : 0;

  return (
    <div>
      <div style={{ fontSize:10,fontWeight:600,letterSpacing:"0.10em",textTransform:"uppercase",color:C.textDim,marginBottom:10,fontFamily:"Roboto,system-ui,sans-serif" }}>Recent Sessions</div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} overflow="hidden">
        <defs>
          <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.sky} stopOpacity="0.20"/>
            <stop offset="100%" stopColor={C.sky} stopOpacity="0.01"/>
          </linearGradient>
        </defs>
        {[0,0.33,0.66,1].map(f=>(
          <line key={f} x1={PL} y1={PT+iH*(1-f)} x2={W-PR} y2={PT+iH*(1-f)} stroke="rgba(0,0,0,0.06)" strokeWidth="1"/>
        ))}
        {[0,0.33,0.66,1].map(f=>(
          <text key={f} x={PL-4} y={PT+iH*(1-f)+4} textAnchor="end" fontSize="9" fill={C.textDim} fontFamily="Roboto,system-ui,sans-serif">
            {f===0?"0":fmt(Math.round(maxV*f))}
          </text>
        ))}
        <path d={area} fill="url(#cg)"/>
        <path d={smooth} fill="none" stroke={C.sky} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        {pts.map((p,i)=>(
          <circle key={i} cx={p.x} cy={p.y} r={p.v>0?4:2.5}
            fill={p.v>0?C.sky:"rgba(0,0,0,0.12)"} stroke="white" strokeWidth="1.5"/>
        ))}
        {week.map((w,i)=>(
          <text key={i} x={PL+i*(iW/6)} y={H-3} textAnchor="middle" fontSize="10"
            fill={w.isToday?C.sky:C.textDim} fontFamily="Roboto,system-ui,sans-serif"
            fontWeight={w.isToday?"600":"400"}>
            {w.label}
          </text>
        ))}
      </svg>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}` }}>
        <div style={{ fontSize:13,color:C.textMid,fontFamily:"Roboto,system-ui,sans-serif" }}>
          Avg <span style={{ fontWeight:700,color:C.text }}>{fmt(avgDur)}</span> / session
        </div>
        <div style={{ fontSize:13,fontFamily:"Roboto,system-ui,sans-serif" }}>
          <span style={{ fontWeight:700,color:C.text }}>{fmt(allTime)}</span>
          <span style={{ color:C.textMid }}> total</span>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   ACTIVITY ROW — expandable
══════════════════════════════════════════════════ */
function ActivityItem({ session, showDate, isLast }) {
  const [open,setOpen] = useState(false);
  return (
    <div>
      {/* Main row — min 52px touch target */}
      <div onClick={()=>setOpen(v=>!v)} style={{
        display:"flex",alignItems:"center",gap:12,
        padding:"13px 0",cursor:"pointer",minHeight:52,
        borderBottom:isLast&&!open?"none":`1px solid ${C.border}`,
      }}>
        <div style={{
          width:42,height:42,borderRadius:13,flexShrink:0,
          background:"linear-gradient(135deg,#d8f0f8,#c2e6f2)",
          border:"1px solid rgba(91,184,212,0.18)",
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:20,
        }}>☁️</div>
        <div style={{ flex:1,minWidth:0 }}>
          <div style={{ fontSize:14,fontWeight:600,color:C.text,fontFamily:"Roboto,system-ui,sans-serif",marginBottom:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>
            {session.techniqueName}
          </div>
          <div style={{ fontSize:12,color:C.textDim,fontFamily:"Roboto,system-ui,sans-serif" }}>
            {showDate ? fmtDT(session.timestamp) : fmtT(session.timestamp)}
          </div>
        </div>
        <div style={{ display:"flex",alignItems:"center",gap:6,flexShrink:0 }}>
          <div style={{ fontSize:14,fontWeight:600,color:C.textMid,fontFamily:"Roboto,system-ui,sans-serif" }}>{fmt(session.duration)}</div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.textDim} strokeWidth="2.5" strokeLinecap="round"
            style={{ transform:open?"rotate(180deg)":"none",transition:"transform 0.25s",flexShrink:0 }}>
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
      </div>
      {open && (
        <div style={{ paddingBottom:14,paddingLeft:54,animation:"expandIn 0.2s ease",borderBottom:isLast?"none":`1px solid ${C.border}` }}>
          <div style={{ background:"rgba(0,0,0,0.03)",borderRadius:12,padding:"12px 14px" }}>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:10 }}>
              {[
                {label:"Sessions",value:`${session.sessions}/${session.totalSessions}`},
                {label:"Duration",value:fmt(session.duration)},
                {label:"Status",  value:session.completed?"Done":"Stopped"},
              ].map(s=>(
                <div key={s.label} style={{ textAlign:"center" }}>
                  <div style={{ fontSize:9,textTransform:"uppercase",letterSpacing:"0.10em",color:C.textDim,marginBottom:3,fontFamily:"Roboto,system-ui,sans-serif" }}>{s.label}</div>
                  <div style={{ fontSize:12,fontWeight:700,color:s.label==="Status"?(session.completed?C.teal:C.textMid):C.text,fontFamily:"Roboto,system-ui,sans-serif" }}>{s.value}</div>
                </div>
              ))}
            </div>
            <div style={{ display:"flex",gap:5 }}>
              {TECHNIQUES.find(t=>t.id===session.technique)?.phases.map((p,i)=>(
                <div key={i} style={{ flex:1,background:`${PP[p.name]?.base}18`,border:`1px solid ${PP[p.name]?.base}33`,borderRadius:8,padding:"6px 4px",textAlign:"center" }}>
                  <div style={{ fontSize:9,fontWeight:600,color:PP[p.name]?.base,marginBottom:1,fontFamily:"Roboto,system-ui,sans-serif" }}>{p.name}</div>
                  <div style={{ fontSize:12,fontWeight:700,color:C.text,fontFamily:"Roboto,system-ui,sans-serif" }}>{p.duration}s</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════
   BOTTOM TAB BAR
══════════════════════════════════════════════════ */
function TabBar({ active, onChange }) {
  const tabs = [
    {
      id:"breathe", label:"Breathing",
      icon: isAct => (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path d="M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z"
            fill={isAct ? C.tab+"33" : "none"}
            stroke={isAct ? C.tab : C.textDim} strokeWidth="1.8" strokeLinejoin="round"/>
          <circle cx="12" cy="9" r="2" fill={isAct ? C.tab : C.textDim}/>
        </svg>
      ),
    },
    {
      id:"insights", label:"Insights",
      icon: isAct => (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8" r="3.5" fill={isAct ? C.tab+"33" : "none"}
            stroke={isAct ? C.tab : C.textDim} strokeWidth="1.8"/>
          <path d="M6 20v-2a6 6 0 0 1 12 0v2"
            stroke={isAct ? C.tab : C.textDim} strokeWidth="1.8" strokeLinecap="round"/>
        </svg>
      ),
    },
  ];

  return (
    <div style={{
      flexShrink:0,
      display:"flex",
      background:C.card,
      borderTop:`1px solid ${C.border}`,
      paddingBottom:0,
    }}>
      {tabs.map(t => (
        <button key={t.id} onClick={()=>onChange(t.id)} style={{
          flex:1,display:"flex",flexDirection:"column",alignItems:"center",
          gap:2,
          /* 56px touch target — Google Material Design minimum */
          paddingTop:10,paddingBottom:10,minHeight:56,
          background:"none",border:"none",cursor:"pointer",
          WebkitTapHighlightColor:"transparent",
        }}>
          {t.icon(active===t.id)}
          <span style={{
            fontSize:11,fontFamily:"Roboto,system-ui,sans-serif",
            fontWeight:active===t.id?600:400,
            color:active===t.id?C.tab:C.textDim,
          }}>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════
   MAIN APP
══════════════════════════════════════════════════ */
export default function BreatheApp() {
  const winH = useWindowHeight();

  const [view,        setView]       = useState("breathe");
  const [tech,        setTech]       = useState(TECHNIQUES[0]);
  const [cycles,      setCycles]     = useState(5);
  const [isActive,    setIsActive]   = useState(false);
  const [isPaused,    setIsPaused]   = useState(false);
  const [curCycle,    setCurCycle]   = useState(0);
  const [phaseIdx,    setPhaseIdx]   = useState(0);
  const [prog,        setProg]       = useState(0);
  const [history,     setHistory]    = useState([]);
  const [showAll,     setShowAll]    = useState(false);
  const [todayTime,   setTodayTime]  = useState(0);
  const [techUsage,   setTechUsage]  = useState({});
  const [done,        setDone]       = useState(false);
  const [storeLoaded, setStoreLoaded]= useState(false);
  const [storeSaving, setStoreSaving]= useState(false);

  // Orb size — measured from its flex container
  const [orbSize,   setOrbSize]    = useState(220);
  const orbWrapRef = useRef(null);

  useEffect(()=>{
    const measure = () => {
      if (!orbWrapRef.current) return;
      const w = orbWrapRef.current.offsetWidth;
      const h = orbWrapRef.current.offsetHeight;
      // Subtract orb wrapper padding (32+16 vertical, 8+8 horizontal) before sizing
      const availW = (w - 16) * 0.94;
      const availH = (h - 48) * 0.94;
      setOrbSize(Math.min(availW, availH, 290));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  },[view]);

  const animRef    = useRef(null);
  const phaseStart = useRef(null);
  const wallStart  = useRef(null);
  const wallPaused = useRef(0);
  const SK = "breathe:data";

  /* Storage load */
  useEffect(()=>{
    (async()=>{
      try {
        const res = await window.storage.get(SK);
        if (res) {
          const d = JSON.parse(res.value);
          const hist = d.history   || [];
          const tu   = d.techUsage || {};
          setHistory(hist);
          setTechUsage(tu);
          const tod = new Date().toDateString();
          setTodayTime(hist.filter(s=>new Date(s.timestamp).toDateString()===tod).reduce((a,s)=>a+s.duration,0));
        }
      } catch(_) {}
      finally { setStoreLoaded(true); }
    })();
  },[]);

  const persist = useCallback(async (nh,ntu) => {
    setStoreSaving(true);
    try { await window.storage.set(SK,JSON.stringify({history:nh,techUsage:ntu,savedAt:Date.now()})); }
    catch(e){ console.error(e); }
    finally { setStoreSaving(false); }
  },[]);

  const curPhase = tech.phases[phaseIdx];

  const saveRecord = useCallback((completed)=>{
    const dur = wallStart.current ? Math.floor((Date.now()-wallStart.current)/1000)+wallPaused.current : wallPaused.current;
    if (dur<2) return;
    const rec = { id:Date.now(),technique:tech.id,techniqueName:tech.name,
      sessions:curCycle+1,totalSessions:cycles,duration:dur,timestamp:Date.now(),completed };
    setHistory(prev=>{
      const next=[rec,...prev];
      setTechUsage(prevTU=>{
        const ntu={...prevTU,[tech.id]:(prevTU[tech.id]||0)+1};
        persist(next,ntu);
        return ntu;
      });
      return next;
    });
    setTodayTime(p=>p+dur);
  },[tech,curCycle,cycles,persist]);

  const hardStop = useCallback((completed=false)=>{
    cancelAnimationFrame(animRef.current);
    saveRecord(completed);
    setIsActive(false);setIsPaused(false);setCurCycle(0);setPhaseIdx(0);setProg(0);
    phaseStart.current=null;wallStart.current=null;wallPaused.current=0;
    if(completed) setDone(true);
  },[saveRecord]);

  useEffect(()=>{
    if(!isActive||isPaused) return;
    const tick=ts=>{
      if(!phaseStart.current) phaseStart.current=ts;
      const e=(ts-phaseStart.current)/1000, dur=curPhase.duration;
      const p=Math.min(e/dur,1);
      setProg(p);
      if(p>=1){
        const np=phaseIdx+1;
        if(np>=tech.phases.length){
          const ns=curCycle+1;
          if(ns>=cycles){hardStop(true);return;}
          setCurCycle(ns);setPhaseIdx(0);
        } else setPhaseIdx(np);
        phaseStart.current=ts;setProg(0);
      }
      animRef.current=requestAnimationFrame(tick);
    };
    animRef.current=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(animRef.current);
  },[isActive,isPaused,phaseIdx,curPhase,tech,curCycle,cycles,hardStop]);

  const begin  = ()=>{ setDone(false);setIsActive(true);setIsPaused(false);setCurCycle(0);setPhaseIdx(0);setProg(0);wallStart.current=Date.now();wallPaused.current=0;phaseStart.current=null; };
  const pause  = ()=>{ cancelAnimationFrame(animRef.current);setIsPaused(true);if(wallStart.current){wallPaused.current+=Math.floor((Date.now()-wallStart.current)/1000);wallStart.current=null;} };
  const resume = ()=>{ setIsPaused(false);wallStart.current=Date.now();phaseStart.current=null; };
  const reset  = ()=>{ cancelAnimationFrame(animRef.current);setIsActive(false);setIsPaused(false);setCurCycle(0);setPhaseIdx(0);setProg(0);phaseStart.current=null;wallStart.current=null;wallPaused.current=0;setDone(false); };

  const today    = new Date().toDateString();
  const todayH   = history.filter(s=>new Date(s.timestamp).toDateString()===today);
  const mostE    = Object.entries(techUsage).sort((a,b)=>b[1]-a[1])[0];
  const mostT    = mostE ? TECHNIQUES.find(t=>t.id===mostE[0]) : null;
  const streak   = (()=>{ const dates=[...new Set(history.map(r=>new Date(r.timestamp).toDateString()))].sort((a,b)=>new Date(b)-new Date(a)); let s=0; const t=new Date(); for(let i=0;i<dates.length;i++){if(Math.round((t-new Date(dates[i]))/86400000)<=i)s++;else break;} return s; })();
  const displayH = showAll ? history : todayH;

  /* ── Loading ── */
  if (!storeLoaded) return (
    <div style={{ position:"fixed",top:0,left:0,right:0,bottom:0,background:"linear-gradient(145deg,#ede8e0,#e6f4f8,#edf5ee)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14 }}>
      <div style={{ width:64,height:64,background:"linear-gradient(145deg,#c8eaf4,#b0dce8,#c0e8d8)",borderRadius:"60% 40% 55% 45%/50% 55% 45% 50%",boxShadow:"0 8px 24px rgba(91,184,212,0.22)",animation:"blobIdle 2.5s ease-in-out infinite" }}/>
      <div style={{ fontSize:22,fontWeight:700,color:C.text,fontFamily:"Roboto,system-ui,sans-serif" }}>breathe</div>
      <div style={{ fontSize:12,color:C.textDim,letterSpacing:"0.12em",textTransform:"uppercase",fontFamily:"Roboto,system-ui,sans-serif" }}>Loading…</div>
      <style>{`@keyframes blobIdle{0%,100%{border-radius:60% 40% 55% 45%/50% 55% 45% 50%}33%{border-radius:55% 45% 40% 60%/45% 50% 55% 50%}66%{border-radius:45% 55% 60% 40%/55% 45% 50% 55%}}*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}`}</style>
    </div>
  );

  /* ── Root shell: position:fixed fills exact visible viewport reliably on Android ── */
  return (
    <div style={{
      position:"fixed",
      top:0, left:0, right:0, bottom:0,
      display:"flex",
      flexDirection:"column",
      overflow:"hidden",
      fontFamily:"Roboto,system-ui,-apple-system,sans-serif",
    }}>
      {/* Warm gradient background — fixed so it doesn't scroll */}
      <div style={{ position:"fixed",inset:0,zIndex:0,
        background:"linear-gradient(150deg,#ede8df 0%,#e6f4f8 42%,#edf5ee 72%,#ede8df 100%)" }}/>
      {/* Soft colour blobs */}
      <div style={{ position:"fixed",inset:0,zIndex:0,pointerEvents:"none",
        background:`
          radial-gradient(ellipse 60% 50% at 10% 10%, rgba(255,220,180,0.32) 0%, transparent 55%),
          radial-gradient(ellipse 50% 60% at 90% 85%, rgba(180,220,240,0.28) 0%, transparent 55%),
          radial-gradient(ellipse 45% 45% at 78% 5%,  rgba(200,240,220,0.22) 0%, transparent 50%),
          radial-gradient(ellipse 40% 40% at 15% 80%, rgba(240,220,200,0.22) 0%, transparent 50%)
        `}}/>

      {/* ══════ BREATHE VIEW ══════ */}
      {view==="breathe" && (
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden", position:"relative", zIndex:1 }}>

          {/* 1. HEADER */}
          <div style={{ padding:"18px 20px 10px", display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }}>
            <div>
              <div style={{ fontSize:26, fontWeight:800, color:C.text, letterSpacing:"-0.03em", fontFamily:"Roboto,system-ui,sans-serif", lineHeight:1 }}>Breathe</div>
              <div style={{ fontSize:9, color:C.textDim, letterSpacing:"0.18em", textTransform:"uppercase", marginTop:3, fontFamily:"Roboto,system-ui,sans-serif" }}>
                {isActive?(isPaused?"paused":`cycle ${curCycle+1} of ${cycles}`):"wellness · calm · focus"}
              </div>
            </div>
            <button onClick={()=>setView("insights")} style={{
              display:"flex", alignItems:"center", gap:6,
              background:C.card, border:`1px solid rgba(91,184,212,0.25)`,
              borderRadius:50, paddingLeft:14, paddingRight:14, height:38,
              color:C.sky, fontSize:13, fontWeight:600,
              fontFamily:"Roboto,system-ui,sans-serif",
              cursor:"pointer", boxShadow:"0 2px 10px rgba(91,184,212,0.12)",
              WebkitTapHighlightColor:"transparent",
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.sky} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
              </svg>
              Insights
            </button>
          </div>

          {/* 2. MODE SELECTOR */}
          <div style={{ padding:"0 20px 6px", flexShrink:0 }}>
            <div style={{ display:"flex", padding:"3px", background:"rgba(255,255,255,0.55)", borderRadius:50, boxShadow:C.shadow }}>
              {TECHNIQUES.map(t=>(
                <button key={t.id} onClick={()=>{if(!isActive)setTech(t);}} style={{
                  flex:1, padding:"9px 2px", borderRadius:50, border:"none",
                  background:tech.id===t.id?"rgba(255,255,255,0.96)":"transparent",
                  color:tech.id===t.id?C.text:C.textDim,
                  fontSize:11.5, fontWeight:tech.id===t.id?700:400,
                  fontFamily:"Roboto,system-ui,sans-serif",
                  cursor:isActive?"default":"pointer",
                  transition:"all 0.22s",
                  boxShadow:tech.id===t.id?C.shadow:"none",
                  opacity:isActive&&tech.id!==t.id?0.38:1,
                  WebkitTapHighlightColor:"transparent",
                  minHeight:40,
                }}>{t.label}</button>
              ))}
            </div>
          </div>

          {/* 3. MAIN — flex:1 with justify-content:space-between */}
          <div style={{
            flex:1, display:"flex", flexDirection:"column",
            justifyContent:"space-between",
            padding:"4px 20px 14px",
            minHeight:0, overflow:"hidden",
          }}>

            {/* Central animation stage — flex:1 centers the orb vertically */}
            <div ref={orbWrapRef} style={{
              flex:1, display:"flex", alignItems:"center", justifyContent:"center",
              minHeight:0, overflow:"hidden",
            }}>
              <BlobOrb size={orbSize} isActive={isActive} isPaused={isPaused}
                phase={isActive?curPhase:null} prog={prog} technique={tech}/>
            </div>

            {/* Controls pushed to bottom by space-between */}
            <div style={{ display:"flex", flexDirection:"column", gap:10, flexShrink:0 }}>

              {/* Phase progress strip */}
              {isActive && (
                <div style={{ display:"flex", gap:4 }}>
                  {tech.phases.map((p,i)=>{
                    const cur=tech.phases.indexOf(curPhase)===i;
                    return (
                      <div key={i} style={{ flex:1, height:3, borderRadius:3, background:cur?PP[p.name].base:"rgba(0,0,0,0.10)", transition:"background 0.4s", position:"relative", overflow:"hidden" }}>
                        {cur&&<div style={{ position:"absolute",top:0,left:0,bottom:0,width:`${prog*100}%`,background:"rgba(255,255,255,0.55)",borderRadius:3 }}/>}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Session complete banner */}
              {done && (
                <div style={{ background:"rgba(6,182,212,0.08)", border:"1px solid rgba(6,182,212,0.18)", padding:"12px 16px", borderRadius:18, textAlign:"center", animation:"fadeIn 0.4s ease" }}>
                  <span style={{ fontSize:13, color:"#0891b2", fontWeight:600 }}>✨ Session Complete! </span>
                  <span style={{ fontSize:12, color:C.textMid }}>Your mind thanks you.</span>
                </div>
              )}

              {/* Info card */}
              <div style={{ background:C.card, padding:"12px 16px", borderRadius:22, boxShadow:C.shadow }}>
                <div style={{ display:"flex", alignItems:"baseline", gap:7, marginBottom:8 }}>
                  <span style={{ fontSize:15, fontWeight:700, color:C.text, fontFamily:"Roboto,system-ui,sans-serif", letterSpacing:"-0.01em" }}>{tech.name}</span>
                  <span style={{ fontSize:10, color:C.textDim, fontFamily:"Roboto,system-ui,sans-serif" }}>{tech.benefit}</span>
                </div>
                <div style={{ display:"flex", gap:5, flexWrap:"nowrap", overflowX:"auto" }}>
                  {tech.phases.map((p,i)=>(
                    <div key={i} style={{
                      display:"flex", alignItems:"center", gap:4,
                      background:`${PP[p.name]?.base}18`, border:`1px solid ${PP[p.name]?.base}35`,
                      borderRadius:20, padding:"4px 10px", flexShrink:0,
                    }}>
                      <div style={{ width:6, height:6, borderRadius:"50%", background:PP[p.name]?.base, flexShrink:0 }}/>
                      <span style={{ fontSize:10, fontWeight:600, color:C.textMid, fontFamily:"Roboto,system-ui,sans-serif" }}>{p.name}</span>
                      <span style={{ fontSize:10, fontWeight:700, color:C.text, fontFamily:"Roboto,system-ui,sans-serif" }}>{p.duration}s</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cycle controls */}
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <button onClick={()=>{if(!isActive)setCycles(c=>Math.max(1,c-1));}} style={{
                  width:44, height:44, borderRadius:"50%", flexShrink:0,
                  background:C.card, border:`1px solid rgba(255,255,255,0.92)`, boxShadow:C.shadow,
                  color:C.text, fontSize:22, cursor:isActive?"default":"pointer",
                  display:"flex", alignItems:"center", justifyContent:"center",
                  opacity:cycles<=1||isActive?0.28:1, WebkitTapHighlightColor:"transparent",
                }}>−</button>
                <div style={{ flex:1, textAlign:"center", background:"rgba(255,255,255,0.70)", borderRadius:14, padding:"9px 8px", boxShadow:C.shadow }}>
                  <span style={{ fontSize:14, fontWeight:600, color:C.text, fontFamily:"Roboto,system-ui,sans-serif" }}>{cycles} Cycles</span>
                  <span style={{ fontSize:11, color:C.textDim, marginLeft:6 }}>~{fmt(cycles*tech.totalCycle)}</span>
                </div>
                <button onClick={()=>{if(!isActive)setCycles(c=>Math.min(20,c+1));}} style={{
                  width:44, height:44, borderRadius:"50%", flexShrink:0,
                  background:C.card, border:`1px solid rgba(255,255,255,0.92)`, boxShadow:C.shadow,
                  color:C.text, fontSize:22, cursor:isActive?"default":"pointer",
                  display:"flex", alignItems:"center", justifyContent:"center",
                  opacity:cycles>=20||isActive?0.28:1, WebkitTapHighlightColor:"transparent",
                }}>+</button>
              </div>

              {/* Primary action — at the very bottom */}
              {!isActive ? (
                <button onClick={begin} style={{
                  width:"100%", height:56, borderRadius:28, border:"none",
                  background:"linear-gradient(135deg,#22d3ee,#06b6d4,#0891b2)",
                  color:"white", fontSize:15, fontWeight:800, letterSpacing:"0.08em", textTransform:"uppercase",
                  cursor:"pointer", boxShadow:"0 6px 20px rgba(6,182,212,0.38)",
                  WebkitTapHighlightColor:"transparent",
                }}>Begin Session</button>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  <div style={{ display:"flex", gap:8 }}>
                    <button onClick={isPaused?resume:pause} style={{
                      flex:2, height:52, borderRadius:26, border:"none",
                      background:isPaused?"linear-gradient(135deg,#34d399,#10b981)":"linear-gradient(135deg,#fb923c,#f97316)",
                      color:"white", fontSize:14, fontWeight:700, letterSpacing:"0.05em", textTransform:"uppercase",
                      cursor:"pointer",
                      boxShadow:isPaused?"0 4px 14px rgba(16,185,129,0.35)":"0 4px 14px rgba(249,115,22,0.35)",
                      WebkitTapHighlightColor:"transparent",
                    }}>{isPaused?"▶  Resume":"⏸  Pause"}</button>
                    <button onClick={reset} style={{
                      flex:1, height:52, borderRadius:26,
                      background:C.card, border:`1px solid rgba(0,0,0,0.08)`,
                      color:C.textMid, fontSize:13, fontWeight:600, letterSpacing:"0.03em", textTransform:"uppercase",
                      cursor:"pointer", boxShadow:C.shadow, WebkitTapHighlightColor:"transparent",
                    }}>Reset</button>
                  </div>
                  <button onClick={()=>hardStop(false)} style={{
                    width:"100%", height:48, borderRadius:24,
                    background:"rgba(255,255,255,0.75)", border:"1px solid rgba(220,38,38,0.18)",
                    color:"rgba(185,28,28,0.70)", fontSize:13, fontWeight:600, letterSpacing:"0.04em", textTransform:"uppercase",
                    cursor:"pointer", WebkitTapHighlightColor:"transparent",
                  }}>End Session</button>
                </div>
              )}

            </div>{/* end controls */}
          </div>{/* end main */}
        </div>
      )}

      {/* ══════ INSIGHTS VIEW ══════ */}
      {view==="insights" && (
        <div style={{
          flex:1,
          overflowY:"auto",
          /* Android momentum scroll */
          WebkitOverflowScrolling:"touch",
          overscrollBehavior:"contain",
          position:"relative",zIndex:1,
        }}>
          <div style={{ padding:"16px 16px 24px" }}>

            {/* Header */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:18 }}>
              <button onClick={()=>setView("breathe")} style={{
                display:"flex", alignItems:"center", gap:6,
                background:C.card, border:`1px solid rgba(0,0,0,0.08)`,
                borderRadius:22, paddingLeft:12, paddingRight:14, height:36,
                color:C.textMid, fontSize:13, fontWeight:600,
                fontFamily:"Roboto,system-ui,sans-serif",
                cursor:"pointer", boxShadow:C.shadow,
                WebkitTapHighlightColor:"transparent",
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.textMid} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>
                </svg>
                Back
              </button>
              <div>
                <div style={{ fontSize:22, fontWeight:800, color:C.text, letterSpacing:"-0.03em", fontFamily:"Roboto,system-ui,sans-serif" }}>Insights</div>
              </div>
              {storeSaving
                ? <div style={{ fontSize:10, color:C.textDim, letterSpacing:"0.10em" }}>Saving…</div>
                : <div style={{ width:60 }}/>
              }
            </div>

            {/* 3 stat cards */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:9,marginBottom:18 }}>
              {[
                {icon:"☁️",value:fmt(todayTime),      label:"Mindful\nMinutes"},
                {icon:"🔥",value:`${streak}`,          label:"Day\nStreak"},
                {icon:"🌿",value:mostT?mostT.label:"—",label:"Top\nTechnique"},
              ].map(s=>(
                <div key={s.label} style={{ background:C.card,borderRadius:18,padding:"14px 10px",textAlign:"center",boxShadow:C.shadow,border:`1px solid rgba(255,255,255,0.90)` }}>
                  <div style={{ fontSize:22,marginBottom:5 }}>{s.icon}</div>
                  <div style={{ fontSize:18,fontWeight:800,color:C.text,letterSpacing:"-0.02em",lineHeight:1,marginBottom:4 }}>{s.value}</div>
                  <div style={{ fontSize:9,color:C.textDim,letterSpacing:"0.05em",lineHeight:1.5,whiteSpace:"pre-line" }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ height:1,background:C.border,marginBottom:18 }}/>

            {/* Weekly chart card */}
            <div style={{ background:C.card,borderRadius:20,padding:"18px 16px 14px",boxShadow:C.shadow,border:`1px solid rgba(255,255,255,0.90)`,marginBottom:20 }}>
              {history.length===0?(
                <div style={{ textAlign:"center",padding:"20px 0",color:C.textDim,fontSize:13 }}>Complete sessions to see your chart</div>
              ):<WeeklyChart history={history}/>}
            </div>

            {/* Recent Activity */}
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10 }}>
              <div style={{ fontSize:18,fontWeight:700,color:C.text,letterSpacing:"-0.02em" }}>Recent Activity</div>
              <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                <span onClick={()=>setShowAll(false)} style={{ fontSize:12,fontWeight:!showAll?600:400,color:!showAll?C.sky:C.textDim,cursor:"pointer",padding:"4px 8px",minHeight:36,display:"flex",alignItems:"center" }}>Today</span>
                <span style={{ fontSize:12,color:C.textDim }}>·</span>
                <span onClick={()=>setShowAll(true)}  style={{ fontSize:12,fontWeight:showAll?600:400,color:showAll?C.sky:C.textDim,cursor:"pointer",padding:"4px 8px",minHeight:36,display:"flex",alignItems:"center" }}>All</span>
              </div>
            </div>

            <div style={{ background:C.card,borderRadius:20,padding:"0 16px",boxShadow:C.shadow,border:`1px solid rgba(255,255,255,0.90)` }}>
              {displayH.length===0?(
                <div style={{ padding:"28px 0",textAlign:"center" }}>
                  <div style={{ fontSize:26,marginBottom:8 }}>🌬️</div>
                  <div style={{ fontSize:13,color:C.textDim }}>{showAll?"No sessions yet.":"No sessions today."}</div>
                </div>
              ):displayH.map((s,i)=>(
                <ActivityItem key={s.id} session={s} showDate={showAll} isLast={i===displayH.length-1}/>
              ))}
            </div>

          </div>
        </div>
      )}

      {/* Bottom tab bar */}
      <TabBar active={view} onChange={setView}/>

      <style>{`
        @keyframes fadeIn   { from{opacity:0;transform:translateY(-5px)} to{opacity:1;transform:translateY(0)} }
        @keyframes expandIn { from{opacity:0;transform:translateY(-4px)} to{opacity:1;transform:translateY(0)} }
        @keyframes blobIdle {
          0%,100%{border-radius:60% 40% 55% 45%/50% 55% 45% 50%}
          33%    {border-radius:55% 45% 40% 60%/45% 50% 55% 50%}
          66%    {border-radius:45% 55% 60% 40%/55% 45% 50% 55%}
        }
        @keyframes blobInhale {
          0%  {border-radius:60% 40% 55% 45%/50% 55% 45% 50%}
          50% {border-radius:48% 52% 46% 54%/52% 46% 54% 48%}
          100%{border-radius:52% 48% 58% 42%/46% 54% 46% 54%}
        }
        @keyframes blobExhale {
          0%  {border-radius:52% 48% 58% 42%/46% 54% 46% 54%}
          50% {border-radius:56% 44% 50% 50%/52% 48% 52% 48%}
          100%{border-radius:60% 40% 55% 45%/50% 55% 45% 50%}
        }
        @keyframes blobHold {
          0%,100%{border-radius:52% 48% 50% 50%/50% 52% 48% 50%}
          50%    {border-radius:50% 50% 52% 48%/52% 48% 50% 50%}
        }
        * {
          box-sizing: border-box;
          -webkit-tap-highlight-color: transparent;
          /* Prevent text size adjustment on orientation change (Android) */
          -webkit-text-size-adjust: 100%;
          text-size-adjust: 100%;
        }
        ::-webkit-scrollbar { width:0; height:0; }
        html, body {
          margin:0; padding:0;
          overscroll-behavior:none;
          /* Prevent bounce on Android Chrome */
          overflow:hidden;
          height:100%;
        }
        button { -webkit-appearance:none; appearance:none; }
      `}</style>
    </div>
  );
}
