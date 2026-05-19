
import { useState, useMemo } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
  ComposedChart, Area, ScatterChart, Scatter
} from "recharts";

const PPA_PRICE = 180;
const YEARS     = 20;
const BASE_GEN  = 135000;

// ── 재무 함수 ──────────────────────────────────────────
function calcCashFlows({ om0, omEsc, degradation }) {
  return Array.from({ length: YEARS }, (_, t) => {
    const gen     = BASE_GEN * Math.pow(1 - degradation / 100, t);
    const revenue = gen * PPA_PRICE;
    const om      = om0 * Math.pow(1 + omEsc / 100, t);
    return revenue - om;
  });
}

// 토지 잔존가치를 포함한 NPV
function npvWithLand(rate, cashflows, capexEquip, capexLand, landAppreciation) {
  const pvCF = cashflows.reduce((s, cf, t) =>
    s + cf / Math.pow(1 + rate, t + 1), 0);
  // 토지 매각 시 세금(양도세) 고려: 간략히 20% 적용
  const landTerminal = capexLand * Math.pow(1 + landAppreciation / 100, YEARS);
  const taxRate = 0.20;
  const gain    = landTerminal - capexLand;
  const netLandTerminal = landTerminal - (gain > 0 ? gain * taxRate : 0);
  const pvLand  = netLandTerminal / Math.pow(1 + rate, YEARS);
  return pvCF + pvLand - capexEquip - capexLand;
}

function irrWithLand(cashflows, capexEquip, capexLand, landAppreciation) {
  let lo = -0.5, hi = 3.0;
  for (let i = 0; i < 120; i++) {
    const mid = (lo + hi) / 2;
    if (npvWithLand(mid, cashflows, capexEquip, capexLand, landAppreciation) > 0) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

// 토지 제외 IRR (비교용)
function irrNoLand(cashflows, capexTotal) {
  let lo = -0.5, hi = 3.0;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const pv  = cashflows.reduce((s, cf, t) => s + cf / Math.pow(1 + mid, t + 1), 0);
    if (pv - capexTotal > 0) lo = mid; else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

function payback(cashflows, capexTotal) {
  let cum = -capexTotal;
  for (let t = 0; t < cashflows.length; t++) {
    cum += cashflows[t];
    if (cum >= 0) return t + (-(cum - cashflows[t])) / cashflows[t];
  }
  return null;
}

// ── 색상 ──────────────────────────────────────────────
const C = {
  blue:  "#60a5fa", gold:  "#fbbf24", green: "#4ade80",
  red:   "#f87171", teal:  "#2dd4bf", purple:"#a78bfa",
  gray:  "#94a3b8", bg0:   "#0f172a", bg1:   "#1e293b",
  bg2:   "#263548", border:"#334155",
};

function Slider({ label, sub, value, set, min, max, step, unit, color }) {
  return (
    <div style={{ background: C.bg1, borderRadius: 10, padding: "13px 15px", border: `1px solid ${color||C.border}` }}>
      <div style={{ fontSize: 11, color: C.gray }}>{label}</div>
      {sub && <div style={{ fontSize: 10, color: "#64748b" }}>{sub}</div>}
      <div style={{ fontSize: 20, fontWeight: 700, color: "#f1f5f9", margin: "4px 0 7px" }}>
        {value}{unit}
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => set(parseFloat(e.target.value))}
        style={{ width: "100%", accentColor: color || C.blue }} />
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:"#475569", marginTop:2 }}>
        <span>{min}{unit}</span><span>{max}{unit}</span>
      </div>
    </div>
  );
}

function KPI({ label, value, sub, color }) {
  return (
    <div style={{ background: C.bg1, borderRadius: 10, padding: "13px 16px", border: `1px solid ${color}` }}>
      <div style={{ fontSize: 11, color: C.gray, marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function App() {
  // 설비 파라미터
  const [discRate,    setDiscRate]    = useState(5);
  const [capexEquip,  setCapexEquip]  = useState(0.7);   // 억원 (기존 운영 → 잔존가치)
  const [capexLand,   setCapexLand]   = useState(0.5);   // 억원
  const [om0,         setOm0]         = useState(200);   // 만원
  const [omEsc,       setOmEsc]       = useState(2);
  const [degradation, setDegradation] = useState(0.5);
  // 토지 파라미터
  const [landApp,     setLandApp]     = useState(1.5);   // % 연간 지가상승률
  const [landUseTax,  setLandUseTax]  = useState(true);  // 양도세 적용 여부

  const capexEquipW = capexEquip * 1e8;
  const capexLandW  = capexLand  * 1e8;
  const om0W        = om0 * 1e4;
  const capexTotal  = capexEquipW + capexLandW;

  const cashFlows = useMemo(() =>
    calcCashFlows({ om0: om0W, omEsc, degradation }),
    [om0W, omEsc, degradation]
  );

  // 토지 종가 계산
  const landTerminalGross = capexLandW * Math.pow(1 + landApp / 100, YEARS);
  const landGain          = landTerminalGross - capexLandW;
  const landTax           = landUseTax && landGain > 0 ? landGain * 0.20 : 0;
  const landTerminalNet   = landTerminalGross - landTax;

  const irrBase  = useMemo(() => irrNoLand(cashFlows, capexTotal),   [cashFlows, capexTotal]);
  const irrFull  = useMemo(() => irrWithLand(cashFlows, capexEquipW, capexLandW, landApp), [cashFlows, capexEquipW, capexLandW, landApp]);
  const npvBase  = useMemo(() => {
    const pv = cashFlows.reduce((s,cf,t) => s + cf/Math.pow(1+discRate/100,t+1), 0);
    return pv - capexTotal;
  }, [cashFlows, capexTotal, discRate]);
  const npvFull  = useMemo(() => npvWithLand(discRate/100, cashFlows, capexEquipW, capexLandW, landApp),
    [discRate, cashFlows, capexEquipW, capexLandW, landApp]);
  const pb       = useMemo(() => payback(cashFlows, capexTotal), [cashFlows, capexTotal]);
  const pvLand   = landTerminalNet / Math.pow(1 + discRate/100, YEARS);

  // 지가상승률 0~5% 시나리오 테이블
  const landScenarios = [0, 0.5, 1, 1.5, 2, 3, 5].map(g => {
    const irr_ = irrWithLand(cashFlows, capexEquipW, capexLandW, g);
    const npv_ = npvWithLand(discRate/100, cashFlows, capexEquipW, capexLandW, g);
    const lv   = capexLandW * Math.pow(1+g/100, YEARS) / 1e8;
    return { 지가상승률: `${g}%`, IRR: irr_.toFixed(1)+"%", NPV: (npv_/1e8).toFixed(2)+"억", 토지종가: lv.toFixed(2)+"억", g, irr_: irr_, npv_: npv_/1e8 };
  });

  // 연도별 데이터
  const yearlyData = useMemo(() => {
    let cumCF = -capexTotal, cumPv = -capexTotal;
    return cashFlows.map((cf, t) => {
      const pv = cf / Math.pow(1+discRate/100, t+1);
      cumCF += cf; cumPv += pv;
      const landVal = capexLandW * Math.pow(1+landApp/100, t+1);
      return {
        year: `${t+1}년`, t: t+1,
        순CF: Math.round(cf/1e4),
        현재가치: Math.round(pv/1e4),
        누적CF: Math.round(cumCF/1e4),
        토지가치: Math.round(landVal/1e4),
      };
    });
  }, [cashFlows, capexTotal, discRate, capexLandW, landApp]);

  // NPV 민감도 (할인율 × 지가상승률)
  const npvGrid = [0,1,2,3].map(g => {
    const row = { 지가상승률: `${g}%` };
    [3,5,7,9,11].forEach(r => {
      row[`${r}%`] = (npvWithLand(r/100, cashFlows, capexEquipW, capexLandW, g)/1e8).toFixed(2);
    });
    return row;
  });

  const fmt억 = v => `${(v/1e8).toFixed(3)}억원`;

  return (
    <div style={{ fontFamily:"'Pretendard','Noto Sans KR',sans-serif", background:C.bg0, color:"#e2e8f0", minHeight:"100vh", padding:24 }}>
    <div style={{ maxWidth:960, margin:"0 auto" }}>

      {/* 헤더 */}
      <div style={{ marginBottom:22, borderBottom:`1px solid ${C.border}`, paddingBottom:14 }}>
        <div style={{ fontSize:11, color:C.gold, letterSpacing:2, marginBottom:4 }}>토지 잔존가치 포함 재무 분석</div>
        <h2 style={{ margin:0, fontSize:21, color:C.blue, fontWeight:800 }}>
          PPA 180원 × 20년 + 토지 자산가치 — NPV · IRR
        </h2>
        <p style={{ margin:"5px 0 0", fontSize:12, color:C.gray }}>
          설비 잔존가치 + 토지를 별도 자산으로 처리 | 토지는 20년 후 매각 가정 시 Terminal Value 반영
        </p>
      </div>

      {/* 개념 설명 박스 */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12, marginBottom:20 }}>
        {[
          { icon:"🏭", title:"설비 (CAPEX)", body:"감가상각·열화로 가치 소멸. 20년 후 잔존가치 ≈ 0으로 처리.", color:C.blue },
          { icon:"🌾", title:"토지 (Land)", body:"비상각 자산. 지가 상승 시 오히려 가치 증가. 20년 후 매각가를 Terminal Value로 할인.", color:C.teal },
          { icon:"💡", title:"분석 구조", body:"NPV = PV(PPA 현금흐름) + PV(토지 잔존가치) − 총투자비", color:C.gold },
        ].map(({icon,title,body,color}) => (
          <div key={title} style={{ background:C.bg1, borderRadius:10, padding:"13px 16px", border:`1px solid ${color}33` }}>
            <div style={{ fontSize:18, marginBottom:4 }}>{icon}</div>
            <div style={{ fontSize:12, fontWeight:700, color, marginBottom:4 }}>{title}</div>
            <div style={{ fontSize:11, color:C.gray, lineHeight:1.6 }}>{body}</div>
          </div>
        ))}
      </div>

      {/* 파라미터 */}
      <div style={{ marginBottom:8, fontSize:12, fontWeight:600, color:C.gray }}>⚙️ 파라미터 설정</div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:10, marginBottom:20 }}>
        <Slider label="할인율" sub="WACC·기회비용" value={discRate} set={setDiscRate} min={1} max={15} step={0.5} unit="%" color={C.blue} />
        <Slider label="설비 잔존가치" sub="장부가·감정가" value={capexEquip} set={setCapexEquip} min={0.1} max={2} step={0.1} unit="억" color={C.blue} />
        <Slider label="토지 취득가" sub="현재 시가 기준" value={capexLand} set={setCapexLand} min={0.1} max={3} step={0.1} unit="억" color={C.teal} />
        <Slider label="연간 지가상승률" sub="김제 농지 기준" value={landApp} set={setLandApp} min={0} max={5} step={0.25} unit="%" color={C.teal} />
        <Slider label="O&M 비용" sub="연간 유지관리" value={om0} set={setOm0} min={50} max={500} step={10} unit="만원" color={C.gray} />
        <Slider label="O&M 상승률" value={omEsc} set={setOmEsc} min={0} max={5} step={0.5} unit="%" color={C.gray} />
        <Slider label="발전량 감소율" sub="모듈 열화" value={degradation} set={setDegradation} min={0} max={1.5} step={0.1} unit="%" color={C.gray} />
      </div>

      {/* 토지 세금 토글 */}
      <div style={{ marginBottom:20, display:"flex", alignItems:"center", gap:14 }}>
        <div style={{ fontSize:12, color:C.gray }}>토지 양도세 적용 (양도차익 × 20% 가정):</div>
        <button onClick={() => setLandUseTax(!landUseTax)} style={{
          padding:"5px 18px", borderRadius:6, border:"none", cursor:"pointer",
          background: landUseTax ? "#16a34a" : "#475569",
          color:"#fff", fontSize:12, fontWeight:600
        }}>{landUseTax ? "✅ 적용" : "⬜ 미적용"}</button>
        <div style={{ fontSize:11, color:"#64748b" }}>
          예상 양도세: {(landTax/1e4).toFixed(0)}만원 | 세후 매각가: {(landTerminalNet/1e8).toFixed(3)}억원
        </div>
      </div>

      {/* KPI */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:12, marginBottom:20 }}>
        <KPI label="토지 제외 IRR" value={`${irrBase.toFixed(1)}%`}
          sub="PPA 현금흐름만" color={C.blue} />
        <KPI label="토지 포함 IRR ★" value={`${irrFull.toFixed(1)}%`}
          sub={`+${(irrFull-irrBase).toFixed(1)}%p 향상`} color={C.teal} />
        <KPI label="토지 제외 NPV" value={`${(npvBase/1e8).toFixed(2)}억`}
          sub={`할인율 ${discRate}%`} color={npvBase>0?C.green:C.red} />
        <KPI label="토지 포함 NPV ★" value={`${(npvFull/1e8).toFixed(2)}억`}
          sub={`+${((npvFull-npvBase)/1e8).toFixed(2)}억 향상`} color={npvFull>0?C.green:C.red} />
        <KPI label="20년 후 토지 PV" value={`${(pvLand/1e8).toFixed(3)}억`}
          sub={`종가 ${(landTerminalNet/1e8).toFixed(2)}억 → 할인`} color={C.teal} />
      </div>

      {/* 투자 구조 시각화 */}
      <div style={{ background:C.bg1, borderRadius:10, padding:"16px 18px", border:`1px solid ${C.border}`, marginBottom:18 }}>
        <div style={{ fontSize:13, fontWeight:600, color:"#cbd5e1", marginBottom:12 }}>투자·회수 구조 분해</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:10 }}>
          {[
            { label:"총 초기투자", val:(capexTotal/1e8).toFixed(2)+"억", sub:`설비 ${capexEquip}억 + 토지 ${capexLand}억`, color:C.red, icon:"💸" },
            { label:"PPA 현금흐름 PV", val:fmt억(cashFlows.reduce((s,cf,t)=>s+cf/Math.pow(1+discRate/100,t+1),0)), sub:"20년 할인 합계", color:C.blue, icon:"⚡" },
            { label:"토지 잔존가치 PV", val:fmt억(pvLand), sub:`${YEARS}년 후 세후 매각가 할인`, color:C.teal, icon:"🌾" },
            { label:"최종 NPV", val:fmt억(npvFull), sub:npvFull>0?"투자 타당 ✅":"재검토 필요 ❌", color:npvFull>0?C.green:C.red, icon:"💰" },
          ].map(({label,val,sub,color,icon}) => (
            <div key={label} style={{ background:C.bg0, borderRadius:8, padding:"12px 14px", border:`1px solid ${color}44`, textAlign:"center" }}>
              <div style={{ fontSize:20 }}>{icon}</div>
              <div style={{ fontSize:10, color:C.gray, margin:"4px 0 2px" }}>{label}</div>
              <div style={{ fontSize:16, fontWeight:800, color }}>{val}</div>
              <div style={{ fontSize:10, color:"#64748b", marginTop:2 }}>{sub}</div>
            </div>
          ))}
        </div>
        {/* 흐름 화살표 */}
        <div style={{ marginTop:12, padding:"10px 14px", background:"#0f172a", borderRadius:8, fontSize:12, color:C.gray, textAlign:"center", lineHeight:2 }}>
          NPV = <span style={{color:C.blue}}>PV(PPA 현금흐름)</span> + <span style={{color:C.teal}}>PV(토지 잔존가치)</span> − <span style={{color:C.red}}>총투자비</span>
          &nbsp;=&nbsp;
          <span style={{color:C.blue}}>{fmt억(cashFlows.reduce((s,cf,t)=>s+cf/Math.pow(1+discRate/100,t+1),0))}</span>
          &nbsp;+&nbsp;<span style={{color:C.teal}}>{fmt억(pvLand)}</span>
          &nbsp;−&nbsp;<span style={{color:C.red}}>{(capexTotal/1e8).toFixed(2)}억원</span>
          &nbsp;= <span style={{color:npvFull>0?C.green:C.red, fontWeight:700}}>{fmt억(npvFull)}</span>
        </div>
      </div>

      {/* 차트 2열 */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:16 }}>

        {/* 연도별 토지가치 vs 누적CF */}
        <div style={{ background:C.bg1, borderRadius:10, padding:14, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:12, fontWeight:600, color:"#cbd5e1", marginBottom:8 }}>
            누적현금흐름 vs 토지가치 추이 (만원)
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <ComposedChart data={yearlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis dataKey="year" tick={{fontSize:9,fill:"#64748b"}} interval={3} />
              <YAxis tick={{fontSize:9,fill:"#64748b"}} />
              <Tooltip contentStyle={{background:C.bg1,border:`1px solid ${C.border}`,fontSize:11}}
                formatter={v=>[`${v.toLocaleString()}만원`]} />
              <Legend wrapperStyle={{fontSize:10}} />
              <ReferenceLine y={0} stroke={C.red} strokeDasharray="3 2" />
              <Area type="monotone" dataKey="누적CF" stroke={C.blue} fill="#1e3a5f" strokeWidth={2} name="누적현금흐름" />
              <Line type="monotone" dataKey="토지가치" stroke={C.teal} strokeWidth={2} dot={false} name="토지가치" strokeDasharray="5 3" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* IRR 비교 시나리오 */}
        <div style={{ background:C.bg1, borderRadius:10, padding:14, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:12, fontWeight:600, color:"#cbd5e1", marginBottom:8 }}>
            지가상승률별 IRR 변화
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={landScenarios}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis dataKey="지가상승률" tick={{fontSize:9,fill:"#64748b"}} />
              <YAxis tick={{fontSize:9,fill:"#64748b"}} domain={[0,'auto']} />
              <Tooltip contentStyle={{background:C.bg1,border:`1px solid ${C.border}`,fontSize:11}}
                formatter={v=>[typeof v==='number'?`${v.toFixed(1)}%`:v]} />
              <ReferenceLine y={discRate} stroke={C.red} strokeDasharray="4 2"
                label={{value:`할인율 ${discRate}%`,fill:C.red,fontSize:10}} />
              <Bar dataKey="irr_" name="IRR(%)" fill={C.teal} radius={[4,4,0,0]}
                label={{position:"top",fill:C.gold,fontSize:10,formatter:v=>`${v.toFixed(1)}%`}} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 민감도 테이블: 할인율 × 지가상승률 */}
      <div style={{ background:C.bg1, borderRadius:10, padding:"14px 16px", border:`1px solid ${C.border}`, marginBottom:16 }}>
        <div style={{ fontSize:12, fontWeight:600, color:"#cbd5e1", marginBottom:10 }}>
          NPV 민감도 매트릭스 (억원) — 행: 지가상승률 / 열: 할인율
        </div>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
          <thead>
            <tr style={{ background:"#1a2744", color:C.gray }}>
              <th style={{ padding:"7px 12px", textAlign:"left", borderBottom:`1px solid ${C.border}` }}>지가상승률 ↓ / 할인율 →</th>
              {[3,5,7,9,11].map(r => (
                <th key={r} style={{ padding:"7px 12px", textAlign:"center", borderBottom:`1px solid ${C.border}`,
                  color: r === discRate ? C.gold : C.gray }}>
                  {r}%{r===discRate?" ★":""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {npvGrid.map((row, i) => (
              <tr key={i} style={{ background: i%2===0?C.bg1:C.bg2 }}>
                <td style={{ padding:"6px 12px", color:C.teal, fontWeight:600 }}>{row["지가상승률"]}</td>
                {[3,5,7,9,11].map(r => {
                  const val = parseFloat(row[`${r}%`]);
                  return (
                    <td key={r} style={{ padding:"6px 12px", textAlign:"center",
                      color: val>0?C.green:C.red,
                      background: r===discRate?"#1e3a5f22":undefined,
                      fontWeight: r===discRate?700:400 }}>
                      {row[`${r}%`]}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 투자판단 요약 */}
      <div style={{ background:C.bg0, border:`1px solid ${C.border}`, borderRadius:10, padding:"16px 20px", fontSize:12, lineHeight:1.9 }}>
        <div style={{ fontWeight:700, color:"#f1f5f9", fontSize:14, marginBottom:10 }}>📋 토지 자산 포함 투자판단 요약</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
          <div>
            <div style={{ color:C.teal, fontWeight:600, marginBottom:4 }}>토지 자산의 재무적 효과</div>
            <div style={{ color:C.gray }}>
              토지 제외 IRR: <span style={{color:C.blue}}>{irrBase.toFixed(1)}%</span><br/>
              토지 포함 IRR: <span style={{color:C.teal,fontWeight:700}}>{irrFull.toFixed(1)}%</span>
              <span style={{fontSize:11}}> (+{(irrFull-irrBase).toFixed(1)}%p)</span><br/>
              토지 NPV 기여: <span style={{color:C.teal}}>{fmt억(pvLand - capexLandW)}</span><br/>
              20년 후 토지 종가: <span style={{color:C.gold}}>{fmt억(landTerminalGross)}</span>
              {landUseTax && <span style={{color:C.red,fontSize:10}}> (세전)</span>}
            </div>
          </div>
          <div>
            <div style={{ color:C.gold, fontWeight:600, marginBottom:4 }}>실무 고려사항</div>
            <div style={{ color:C.gray }}>
              · 토지는 PPA 종료 후에도 재활용 가능 (재계약·용도변경)<br/>
              · 농지전용 규제로 유동성 제약 가능 — 할인율 상향 검토<br/>
              · 실제 매각보다 담보 활용(LTV)이 현실적일 수 있음<br/>
              · 지가상승률 0% 가정에서도 NPV 양수면 보수적으로 안전
            </div>
          </div>
        </div>
        <div style={{ marginTop:12, padding:"9px 13px", background:"#1e293b", borderRadius:8, color:"#94a3b8", fontSize:11 }}>
          ※ 이미 운영 중인 발전소라면 설비·토지 취득가가 아닌 <strong style={{color:"#f1f5f9"}}>현재 시가(감정가)</strong>를 입력하는 것이 경제적 의사결정에 더 정확합니다. 회계적 장부가액은 기회비용 분석에 적합하지 않습니다.
        </div>
      </div>

    </div>
    </div>
  );
}
