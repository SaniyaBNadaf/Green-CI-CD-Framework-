import React from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const C = { conventional: "#5b6b7a", green: "#23764a" };

function latestPair(runs) {
  const done = runs.filter((r) => r.status === "done" && r.result);
  for (const g of done.filter((r) => r.mode === "green")) {
    const c = done.find(
      (r) =>
        r.mode === "conventional" &&
        (r.result.head_sha ?? null) === (g.result.head_sha ?? null) &&
        Math.abs(r.created_at - g.created_at) <= 86400
    );
    if (c) return [c.result, g.result];
  }
  return null;
}

const saving = (c, g) => (c > 0 ? Math.round(((c - g) / c) * 100) : 0);

function CombinedTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const diff = d.cRaw > 0 ? Math.round(((d.cRaw - d.gRaw) / d.cRaw) * 100) : 0;
  return (
    <div className="panel" style={{ margin: 0, padding: "10px 12px", fontSize: 13 }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.metric}</div>
      <div>Conventional: <b>{d.cRaw}{d.unit}</b> ({d.Conventional}%)</div>
      <div>Green CI: <b>{d.gRaw}{d.unit}</b> ({d.Green}%)</div>
      <div style={{ color: diff >= 0 ? C.green : "#b3372f", fontWeight: 600, marginTop: 4 }}>
        Difference: {diff >= 0 ? `${diff}% saved` : `${Math.abs(diff)}% higher`}
      </div>
    </div>
  );
}

export function Compare({ runs }) {
  const pair = latestPair(runs);
  if (!pair) {
    return (
      <>
        <h2>Conventional vs green</h2>
        <div className="panel">
          <p className="hint" style={{ margin: 0 }}>
            No completed Conventional + Green comparison yet. Click <b>Run both and compare</b> above to generate
            the combined comparison chart (Duration, CPU time, Peak memory, Energy, Tests run) and CPU usage timeline.
          </p>
        </div>
      </>
    );
  }
  const [c, g] = pair;
  const metrics = [
    ["Duration", "duration_s", " s"],
    ["CPU time", "cpu_seconds", " s"],
    ["Peak memory", "peak_mem_mb", " MB"],
    ["Energy", "energy_j", " J"],
    ["Tests run", "tests_selected", ""],
  ];

  const combined = metrics.map(([label, key, unit]) => {
    const cVal = c[key] ?? 0;
    const gVal = g[key] ?? 0;
    const base = cVal > 0 ? cVal : gVal > 0 ? gVal : 1;
    return {
      metric: label,
      Conventional: cVal > 0 ? 100 : 0,
      Green: Math.round((gVal / base) * 1000) / 10,
      cRaw: cVal,
      gRaw: gVal,
      unit,
      savedPct: saving(cVal, gVal),
    };
  });

  const barCards = [
    ["Duration (s)", "duration_s"],
    ["CPU time (s)", "cpu_seconds"],
    ["Peak memory (MB)", "peak_mem_mb"],
    [`Energy (J, ${g.energy_method})`, "energy_j"],
  ];

  const cSamples = c.samples || [];
  const gSamples = g.samples || [];
  const n = Math.max(cSamples.length, gSamples.length);
  const series = Array.from({ length: n }, (_, i) => ({
    t: (cSamples[i] || gSamples[i]).t,
    conventional: cSamples[i]?.cpu ?? null,
    green: gSamples[i]?.cpu ?? null,
  }));
  const energyLabel = g.energy_method === "measured" ? "Measured via RAPL" : "Estimated from CPU time";

  return (
    <>
      <h2>Conventional vs green</h2>
      <div className="panel saved">
        <div><div className="big">{saving(c.energy_j, g.energy_j)}%</div><div className="hint">less energy ({energyLabel})</div></div>
        <div className="kv"><b>Time saved</b><span>{saving(c.duration_s, g.duration_s)}%</span></div>
        <div className="kv"><b>CPU time saved</b><span>{saving(c.cpu_seconds, g.cpu_seconds)}%</span></div>
        <div className="kv"><b>Tests run</b><span>{g.tests_selected} of {c.tests_selected}</span></div>
      </div>
      {g.exit_code !== c.exit_code && (
        <p className="err">The two runs ended with different results (conventional exit {c.exit_code}, green exit {g.exit_code}). Check the logs — if tests failed with missing packages, tick "Install dependencies first".</p>
      )}

      <div className="panel chart">
        <h4>Conventional vs Green CI comparison (% of Conventional, showing difference)</h4>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={combined}>
            <CartesianGrid vertical={false} stroke="#d6ded7" />
            <XAxis dataKey="metric" />
            <YAxis width={46} unit="%" />
            <Tooltip content={<CombinedTooltip />} />
            <Legend />
            <Bar dataKey="Conventional" name="Conventional (100%)" fill={C.conventional} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Green" name="Green CI" fill={C.green} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="scroll" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr><th>Metric</th><th style={{ textAlign: "right" }}>Conventional</th><th style={{ textAlign: "right" }}>Green CI</th><th style={{ textAlign: "right" }}>Difference</th></tr>
            </thead>
            <tbody>
              {combined.map((m) => (
                <tr key={m.metric}>
                  <td>{m.metric}</td>
                  <td className="num">{m.cRaw}{m.unit}</td>
                  <td className="num">{m.gRaw}{m.unit}</td>
                  <td className="num">
                    <span className={`badge ${m.savedPct > 0 ? "" : m.savedPct < 0 ? "bad" : "grey"}`}>
                      {m.savedPct > 0 ? `${m.savedPct}% saved` : m.savedPct < 0 ? `+${Math.abs(m.savedPct)}%` : "0% diff"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="charts">
        {barCards.map(([title, key]) => (
          <div className="panel chart" key={key}>
            <h4>{title}</h4>
            <ResponsiveContainer width="100%" height={170}>
              <BarChart data={[{ name: "Run", Conventional: c[key], Green: g[key] }]}>
                <CartesianGrid vertical={false} stroke="#d6ded7" />
                <XAxis dataKey="name" hide />
                <YAxis width={44} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Conventional" fill={C.conventional} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Green" fill={C.green} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>

      {n > 1 && (
        <div className="panel chart">
          <h4>CPU usage over time (%, all cores)</h4>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={series}>
              <CartesianGrid stroke="#d6ded7" />
              <XAxis dataKey="t" unit="s" />
              <YAxis width={44} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="conventional" name="Conventional" stroke={C.conventional} dot={false} connectNulls />
              <Line type="monotone" dataKey="green" name="Green" stroke={C.green} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </>
  );
}
