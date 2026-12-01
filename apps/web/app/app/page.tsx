"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "../../components/Logo";
import { getQorexNative } from "@qorechain/qorex-types";

const CHAIN_ID = "qorechain-diana";
const EXPLORER = "https://explore.qore.network";
const TABS = ["Exposure", "Crew room", "Evacuate", "Proof", "Contract mode"] as const;

// The orchestrator sends bigints as {$big: "…"}.
const parse = (text: string) =>
  JSON.parse(text, (_k, v) => (v && typeof v === "object" && typeof v.$big === "string" ? BigInt(v.$big) : v));

async function api(path: string, body?: unknown) {
  const res = await fetch(`/api${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let value: any;
  try {
    value = parse(text);
  } catch {
    throw new Error("The crew is not reachable. Start it with: pnpm agents");
  }
  if (!res.ok) throw new Error(value.error ?? `HTTP ${res.status}`);
  return value;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Scans and drills run on the server for a minute or more, longer than a free host
 * or a proxy will hold one request. So they are started, then read until finished.
 * A few failed reads in a row (for example while the host wakes up) are tolerated.
 */
async function pollRun(id: string, finished: (run: any) => boolean) {
  let failures = 0;
  for (let i = 0; i < 240; i++) {
    let run: any;
    try {
      run = await api(`/runs/${id}`);
      failures = 0;
    } catch (e) {
      if (++failures >= 6) throw e;
      await sleep(3000);
      continue;
    }
    if (run.status === "failed") throw new Error(run.error ?? "The run failed.");
    if (run.drillError) throw new Error(run.drillError);
    if (finished(run)) return run;
    await sleep(2500);
  }
  throw new Error("The crew took too long. Try again.");
}

/** A model that could not answer abstains. Say so plainly instead of showing its raw error. */
function auditorNote(a: any): string {
  const reason = String(a.verdict?.reason ?? "");
  if (!a.verdict?.abstained) return reason.slice(0, 150);
  if (/credit balance|insufficient|billing/i.test(reason)) return "Its model account has no credit, so it abstained.";
  if (/429|quota|rate.?limit/i.test(reason)) return "Its model was rate limited, so it abstained.";
  if (/timeout|timed out|aborted/i.test(reason)) return "Its model timed out, so it abstained.";
  return "Its model could not answer, so it abstained.";
}

const qor = (uqor: bigint | string | number) => (Number(uqor) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;
const Tx = ({ hash }: { hash?: string }) =>
  hash ? (
    <a className="mono" href={`${EXPLORER}/tx/${hash}?network=testnet`} target="_blank" rel="noreferrer">
      {short(hash)}
    </a>
  ) : (
    <span className="dim">no tx</span>
  );

export default function Page() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Exposure");
  const [address, setAddress] = useState("");
  const [destination, setDestination] = useState("");
  const [memo, setMemo] = useState("");
  const [run, setRun] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [source, setSource] = useState("");
  const [report, setReport] = useState<any>(null);
  const [guardian, setGuardian] = useState("");
  const [last, setLast] = useState<any>(null);

  // The last real drill, shown on the Proof page until this scan has its own.
  useEffect(() => {
    api("/drill/last").then(setLast).catch(() => {});
  }, []);

  // A run lives on the server. Its id in the address bar lets a reload bring it back.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("run");
    if (!id) return;
    api(`/runs/${id}`)
      .then((r) => {
        setAddress(r.address);
        if (r.status === "running") {
          task("The crew is working", async () => setRun(await pollRun(id, (x) => x.status !== "running")));
          return;
        }
        setRun(r);
        setDestination(r.userDestination ?? "");
        setMemo(r.memo ?? "");
      })
      .catch(() => window.history.replaceState(null, "", window.location.pathname));
  }, []);
  const [patched, setPatched] = useState<any>(null);

  async function task(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  const wallet = () => {
    const native = getQorexNative();
    if (!native) throw new Error("QoreX is not installed in this browser.");
    return native;
  };

  const connect = () =>
    task("Connecting QoreX", async () => {
      const q = wallet();
      await q.enable(CHAIN_ID);
      setAddress((await q.getKey(CHAIN_ID)).bech32Address);
    });

  const scan = () =>
    task("The crew is working", async () => {
      const started = await api("/runs", { address, destination: destination || undefined, memo: memo || undefined, async: true });
      window.history.replaceState(null, "", `?run=${started.id}`);
      const next = await pollRun(started.id, (x) => x.status !== "running");
      setRun(next);
    });

  const drill = (phase: "before" | "after") =>
    task(`Running the ${phase} drill on the twin account`, async () => {
      await api(`/runs/${run.id}/drill`, { phase, async: true });
      setRun(await pollRun(run.id, (x) => !x.drillRunning && !!x.drills?.[phase]));
    });

  const sign = () =>
    task("Waiting for QoreX", async () => {
      const q = wallet();
      await q.enable(CHAIN_ID);
      const key = await q.getKey(CHAIN_ID);
      if (key.bech32Address !== run.address) throw new Error(`Switch QoreX to ${run.address}.`);
      const result = await q.signAndBroadcast({
        chainId: CHAIN_ID,
        messages: run.bundle.messages.map((m: any) => ({ typeUrl: m.typeUrl, value: m.value })),
        memo: "evac",
      });
      if (result.code !== 0) throw new Error(`The chain refused the bundle (code ${result.code}): ${result.txHash}`);
      for (let attempt = 0; ; attempt++) {
        try {
          setRun(await api(`/runs/${run.id}/signed`, { txHash: result.txHash }));
          return;
        } catch (e) {
          if (attempt >= 9) throw e;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    });

  const before = run?.drills?.before;
  const after = run?.drills?.after;
  const useLast = !before && !after && !!last;
  const shownBefore = useLast ? last.before : before?.result;
  const shownAfter = useLast ? last.after : after?.result;
  const exposure = run?.exposure;
  const Meter = ({ label, uqor, note, empty }: { label: string; uqor?: bigint | string; note?: string; empty?: string }) => (
    <div className="panel">
      <div className="dim">{label}</div>
      {uqor === undefined ? (
        <div className="meter dim">{empty ?? "—"}</div>
      ) : (
        <>
          <div className={`meter ${BigInt(uqor) > 0n ? "red" : "green"}`}>{qor(uqor)} QOR</div>
          <div className="bar">
            <div style={{ width: BigInt(uqor) > 0n ? "100%" : "0%" }} />
          </div>
        </>
      )}
      {note && <div className="dim">{note}</div>}
    </div>
  );
  const needRun = <div className="panel dim">Scan an address on the Exposure screen first.</div>;

  return (
    <main className="shell">
      <div className="shell-top">
        <Logo />
        <nav aria-label="Site">
          <Link href="/docs">Docs</Link>
          <Link href="/">Home</Link>
        </nav>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} aria-current={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {busy && <div className="panel amber">{busy}…</div>}
      {error && (
        <div className="panel red" role="alert">
          {error}
        </div>
      )}

      {tab === "Exposure" && (
        <>
          <div className="panel">
            <label>
              Your testnet address
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="qor1… or 0x…" />
            </label>
            <label>
              Where to move funds (optional; must have a proven post-quantum key)
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="leave empty to keep funds here" />
            </label>
            <label>
              Account note (optional, treated as untrusted text)
              <textarea rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} />
            </label>
            <button onClick={scan} disabled={!address || !!busy}>
              Scan
            </button>{" "}
            <button className="ghost" onClick={connect} disabled={!!busy}>
              Use my QoreX address
            </button>
          </div>
          {exposure && (
            <>
              <Meter label="Reachable with the classical key alone" uqor={exposure.reachableUqor} note={exposure.basis} />
              <div className="panel">
                <p>
                  <strong className={run.advice.level === "low" ? "green" : run.advice.level === "medium" ? "amber" : "red"}>
                    {run.advice.level.toUpperCase()} RISK
                  </strong>{" "}
                  {run.advice.summary}
                </p>
                <div className="paths">
                  {run.advice.paths.map((p: any) => (
                    <div className="path" key={p.id}>
                      <div className="path-title">{p.title}</div>
                      <div className="dim">{p.how}</div>
                      <div className="amber">Fix: {p.fix}{p.closedByBundle ? "" : " (in your wallet)"}</div>
                    </div>
                  ))}
                </div>
                {run.sources && (
                  <div className="dim">
                    <div>QoreChain MCP: {run.sources.mcp.ok ? "answered" : run.sources.mcp.skipped ? "skipped on this host" : `failed (${run.sources.mcp.error})`}</div>
                    <div>
                      QoreScan CBOM:{" "}
                      {run.sources.cbom.ok ? `${run.sources.cbom.components} components` : run.sources.cbom.skipped ? "skipped on this host" : `failed (${run.sources.cbom.error})`}
                    </div>
                    {run.sources.disagreement && <div className="red">{run.sources.disagreement}</div>}
                  </div>
                )}
                <div className="dim mono">
                  balance {qor(exposure.facts.balanceUqor)} QOR · as of block #{exposure.facts.height}
                </div>
              </div>
              <button onClick={() => drill("before")} disabled={!!busy}>
                Run the “before” drill on a twin
              </button>
              {before && (
                <Meter label="Twin, before: still reachable or already taken" uqor={before.result.meterUqor} note={`as of block #${before.result.height}`} />
              )}
            </>
          )}
        </>
      )}

      {tab === "Crew room" &&
        (!run ? (
          needRun
        ) : (
          <>
            <div className="panel">
              <strong className={run.approvals >= 2 ? "green" : "red"}>{run.approvals} of 3 auditors signed</strong>{" "}
              <span className="dim">(2 needed)</span>
              <div className="mono dim">plan {run.bundle.planHash}</div>
              <div className="dim">{run.plannerNote}</div>
              {run.ledger && (
                <div>
                  Ledger: {run.ledger.status} {run.ledger.detail} <Tx hash={run.ledger.txHash} />
                </div>
              )}
            </div>
            <div className="grid">
              {run.audits.map((a: any) => (
                <div className="panel" key={a.role}>
                  <strong>{a.role}</strong> <span className={a.approve ? "green" : a.verdict?.abstained ? "amber" : "red"}>
                      {a.approve ? "signed" : a.verdict?.abstained ? "abstained" : "refused"}
                    </span>
                  <div className="mono dim">{a.verdict?.model ?? "no model"}</div>
                  <div title={String(a.verdict?.reason ?? "")}>{auditorNote(a)}</div>
                  {a.problems?.map((p: string) => (
                    <div className="red" key={p}>
                      {p}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <h2 className="sec">Signed work orders (ML-DSA-87)</h2>
            <div className="grid">
              {run.orders.map((o: any) => (
                <div className="panel" key={o.handoff.order.hash}>
                  <strong>
                    {o.from} → {o.to}
                  </strong>
                  <div>{o.handoff.order.task}</div>
                  <div className="mono dim">hop {short(o.handoff.order.hash)}</div>
                  <div className="mono dim">budget {qor(o.handoff.order.order.budget)} QOR</div>
                  <div>
                    {o.handoff.anchor.status} <Tx hash={o.handoff.anchor.txHash} />
                  </div>
                </div>
              ))}
            </div>
          </>
        ))}

      {tab === "Evacuate" &&
        (!run ? (
          needRun
        ) : (
          <div className="panel">
            <h2 className="sec">The bundle ({run.bundle.messages.length} messages)</h2>
            <ol>
              {run.bundle.messages.map((m: any, i: number) => (
                <li key={i}>
                  {m.summary}
                  <div className="mono dim">{m.typeUrl}</div>
                </li>
              ))}
            </ol>
            {run.bundle.manual.map((m: string) => (
              <div className="amber" key={m}>
                Do this yourself: {m}
              </div>
            ))}
            <p className="dim">The crew never holds your keys. Check the decoded messages in QoreX before approving.</p>
            <button onClick={sign} disabled={!run.signable || !!busy || run.signed?.code === 0}>
              Sign once in QoreX
            </button>
            {!run.signable && (
              <p className="red">
                {run.bundle.messages.length ? "Blocked: fewer than 2 auditors signed." : "Nothing to sign."}
              </p>
            )}
            {run.signed && (
              <p className="green">
                Included at block #{run.signed.height} <Tx hash={run.signed.txHash} />
              </p>
            )}
          </div>
        ))}

      {tab === "Proof" &&
        (!run ? (
          needRun
        ) : (
          <>
            <button onClick={() => drill("before")} disabled={!!busy || !!before}>
              Before drill
            </button>{" "}
            <button onClick={() => drill("after")} disabled={!!busy || run.signed?.code !== 0}>
              After drill
            </button>
            <h2 className="sec">Same attacker, same key (twin account)</h2>
            {useLast && (
              <p className="dim">
                Showing the last real drill on the practice account ({new Date(last.at).toLocaleString()}). Press <strong>Before drill</strong> to run one for this scan.
              </p>
            )}
            <div className="grid">
              <Meter label="Before" uqor={shownBefore?.meterUqor} empty="Press Before drill" />
              <Meter label="After" uqor={shownAfter?.meterUqor} empty={run.signed?.code === 0 ? "Press After drill" : "Sign the bundle first"} />
            </div>
            <div className="panel scroll">
              <table>
                <thead>
                  <tr>
                    <th>Attack</th>
                    <th>Before</th>
                    <th>After</th>
                  </tr>
                </thead>
                <tbody>
                  {["native-send", "open-window", "evm-send", "token-approve", "drain-call", "delegation-7702"].map((attack) => (
                    <tr key={attack}>
                      <td>{attack}</td>
                      {[shownBefore, shownAfter].map((d, i) => {
                        const row = d?.rows.find((r: any) => r.attack === attack);
                        return (
                          <td key={i}>
                            {!row ? (
                              <span className="dim">—</span>
                            ) : (
                              <>
                                <span className={row.refused ? "green" : "red"}>{row.refused ? "refused" : "SUCCEEDED"}</span>{" "}
                                <span className="mono dim">
                                  {row.record.kind}
                                  {row.record.code !== undefined && ` · code ${row.record.code}`} · #{row.record.height}
                                </span>
                                <div>{row.record.kind === "included" ? <Tx hash={row.record.txHash} /> : <span className="mono dim">{row.record.txHash && `bytes ${short(row.record.txHash)}`}</span>}</div>
                                {row.refused && <div className="mono dim">{row.record.rawLog?.slice(0, 160)}</div>}
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="dim">Inventory aid, not certification. Testnet only.</p>
          </>
        ))}

      {tab === "Contract mode" && (
        <>
          <div className="panel">
            <label>
              Solidity source of a contract you own
              <textarea rows={12} value={source} onChange={(e) => setSource(e.target.value)} />
            </label>
            <button onClick={() => task("Scanning", async () => setReport(await api("/contract/scan", { source })))} disabled={!source || !!busy}>
              Scan patterns
            </button>
          </div>
          {report && (
            <div className="panel">
              {report.findings.map((f: any) => (
                <p key={f.id}>
                  <span className="red">Line {f.line}:</span> {f.text}
                  <br />
                  <span className="dim">Fix: {f.fix}</span>
                </p>
              ))}
              {report.cbom && (
                <p className="dim">
                  QoreScan CBOM: {report.cbom.ok ? `${report.cbom.components} components` : report.cbom.skipped ? "skipped on this host" : `failed (${report.cbom.error})`}
                </p>
              )}
              {report.template && (
                <>
                  <p>
                    Fixed template available: <code>contracts/src/templates/{report.template}.sol</code>
                  </p>
                  <label>
                    Guardian address (your account, with a proven post-quantum key)
                    <input value={guardian} onChange={(e) => setGuardian(e.target.value)} />
                  </label>
                  <button
                    onClick={() =>
                      task("Testing the template and redeploying", async () =>
                        setPatched(await api("/contract/patch", { source, guardian })),
                      )
                    }
                    disabled={!guardian || !!busy}
                  >
                    Test and redeploy
                  </button>
                </>
              )}
              {patched && (
                <p className="green">
                  New vault <span className="mono">{patched.address}</span> <Tx hash={patched.txHash} />
                  <br />
                  <span className="dim">
                    {patched.tests}. Funds stay in the old contract until you move them with its own owner key.
                  </span>
                </p>
              )}
              <p className="dim">{report.note}</p>
            </div>
          )}
        </>
      )}
    </main>
  );
}
