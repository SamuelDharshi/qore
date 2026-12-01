import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, KeyRound, ListChecks, ScanSearch, ShieldCheck } from "lucide-react";
import { Nav } from "../components/Nav";
import { Reveal } from "../components/Reveal";
import { SceneLoader } from "../components/SceneLoader";
import { ATTACK_LABEL, addressUrl, deployed, lastDrill, qor, short, txUrl } from "../lib/deploy";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: ScanSearch, title: "Scan", text: "See what a stolen key could reach." },
  { icon: ListChecks, title: "Plan", text: "One bundle that closes the gaps." },
  { icon: ShieldCheck, title: "Audit", text: "Three auditors. Two must sign." },
  { icon: KeyRound, title: "Sign", text: "One signature in QoreX." },
];

export default function Landing() {
  const chain = deployed();
  const drill = lastDrill();
  return (
    <>
      <Nav />
      <SceneLoader />
      <main className="lp">
        <section className="hero" style={{ position: "relative" }}>
          <h1>
            Move before <em>Q-Day.</em>
          </h1>
          <p>See what a stolen key could take. Fix it with one signature.</p>
          <div className="cta">
            <Link href="/app" className="btn">
              Open Evac <ArrowUpRight size={18} />
            </Link>
            <Link href="/docs" className="btn ghost">
              Docs
            </Link>
          </div>
          <div className="cue">
            <i /> Scroll
          </div>
        </section>

        <section id="drill">
          <Reveal>
            <h2 className="title">
              Same attacker. Same key. <em>Run it twice.</em>
            </h2>
            <p className="lede">
              {drill
                ? `Six attacks on a twin account. ${qor(drill.before.meterUqor)} reachable before, ${qor(drill.after.meterUqor)} after.`
                : "Six attacks on a twin account, before and after the fix."}
            </p>
          </Reveal>
          {drill && (
            <Reveal i={1}>
              <div className="pair">
                {(["before", "after"] as const).map((phase) => (
                  <div className="col" key={phase}>
                    <h3>{phase}</h3>
                    {drill[phase].rows.map((r) => (
                      <div className="row" key={r.attack}>
                        <span>{ATTACK_LABEL[r.attack] ?? r.attack}</span>
                        <span className={`chip ${r.refused ? "shut" : "open"}`}>{r.refused ? "refused" : "succeeded"}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </Reveal>
          )}
        </section>

        <section id="how">
          <Reveal>
            <h2 className="title">
              Four steps. <em>One signature.</em>
            </h2>
          </Reveal>
          <div className="cards" style={{ marginTop: 40 }}>
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <Reveal key={title} i={i}>
                <div className="card">
                  <span className="n">0{i + 1}</span>
                  <div className="ico">
                    <Icon size={22} strokeWidth={1.75} />
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="chain">
          <Reveal>
            <div className="built">
              <Image src="/qorechain.png" alt="QoreChain" width={36} height={36} />
              <span>Built on QoreChain testnet</span>
            </div>
            <h2 className="title">
              Check it <em>yourself.</em>
            </h2>
          </Reveal>
          <Reveal i={1}>
            <div className="chain" style={{ marginTop: 36 }}>
              {chain ? (
                <>
                  <a className="item" href={addressUrl(chain.ledger)} target="_blank" rel="noreferrer">
                    <div className="k">
                      EvacLedger <ArrowUpRight size={14} />
                    </div>
                    <div className="mono">{short(chain.ledger)}</div>
                  </a>
                  <a className="item" href={addressUrl(chain.factory)} target="_blank" rel="noreferrer">
                    <div className="k">
                      Factory <ArrowUpRight size={14} />
                    </div>
                    <div className="mono">{short(chain.factory)}</div>
                  </a>
                  {chain.transactions.EvacLedger && (
                    <a className="item" href={txUrl(chain.transactions.EvacLedger)} target="_blank" rel="noreferrer">
                      <div className="k">
                        Ledger deployment <ArrowUpRight size={14} />
                      </div>
                      <div className="mono">{short(chain.transactions.EvacLedger)}</div>
                    </a>
                  )}
                  {drill?.hardening && (
                    <a className="item" href={txUrl(drill.hardening)} target="_blank" rel="noreferrer">
                      <div className="k">
                        Fix bundle on the twin <ArrowUpRight size={14} />
                      </div>
                      <div className="mono">{short(drill.hardening)}</div>
                    </a>
                  )}
                  {drill?.before.rows.find((r) => !r.refused)?.record.txHash && (
                    <a className="item" href={txUrl(drill.before.rows.find((r) => !r.refused)!.record.txHash!)} target="_blank" rel="noreferrer">
                      <div className="k">
                        An attack that worked, before <ArrowUpRight size={14} />
                      </div>
                      <div className="mono">{short(drill.before.rows.find((r) => !r.refused)!.record.txHash!)}</div>
                    </a>
                  )}
                  {chain.transactions.auditors && (
                    <a className="item" href={txUrl(chain.transactions.auditors)} target="_blank" rel="noreferrer">
                      <div className="k">
                        Auditors set, ML-DSA-87 signed <ArrowUpRight size={14} />
                      </div>
                      <div className="mono">{short(chain.transactions.auditors)}</div>
                    </a>
                  )}
                </>
              ) : (
                <div className="item dim">Contracts are not deployed yet.</div>
              )}
            </div>
          </Reveal>
        </section>

        <section className="final">
          <Reveal>
            <h2 className="title">
              Try it on a <em>testnet account.</em>
            </h2>
            <div className="cta" style={{ marginTop: 32 }}>
              <Link href="/app" className="btn">
                Open Evac <ArrowUpRight size={18} />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="foot-in">
          <span>Testnet only. Inventory aid, not certification.</span>
          <nav aria-label="Footer">
            <Link href="/docs">Docs</Link>
            <Link href="/app">App</Link>
            <a href="https://explore.qore.network" target="_blank" rel="noreferrer">
              Explorer
            </a>
          </nav>
        </div>
        <div className="mega" aria-hidden="true">
          Evac
        </div>
      </footer>
    </>
  );
}
