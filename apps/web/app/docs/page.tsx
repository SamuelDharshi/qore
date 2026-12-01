import Link from "next/link";
import { Nav } from "../../components/Nav";
import { addressUrl, deployed, txUrl } from "../../lib/deploy";

export const metadata = { title: "Docs · Evac" };
export const dynamic = "force-dynamic";

export default function Docs() {
  const chain = deployed();
  return (
    <>
      <Nav always />
      <article className="doc">
        <h1>Docs</h1>
        <p className="dim">Evac runs on the QoreChain testnet only. It is an inventory aid, not a certification.</p>

        <h2>What it does</h2>
        <p>
          Evac reads an account and works out what someone holding only its classical (secp256k1) key could reach: open EVM
          windows, authz and fee grants, EIP-7702 delegation, or a missing post-quantum key. It then builds one bundle that
          closes those gaps and asks you to sign it once in QoreX.
        </p>

        <h2>The flow</h2>
        <ul>
          <li>Scan: the Inventory agent reads the chain. The QoreChain MCP server and QoreScan give a second opinion.</li>
          <li>Plan: the Planner builds the bundle from the scan. Code writes every message; a model can only suggest a destination.</li>
          <li>Audit: three auditors on different model families re-read the chain and re-derive the bundle. Two must sign.</li>
          <li>Sign: you approve the messages in QoreX. The crew never holds your keys.</li>
          <li>Drill: the same six attacks run on a twin account before and after the fix.</li>
        </ul>

        <h2>How a plan is checked</h2>
        <p>
          Each auditor compares the bundle byte for byte with the one it derives itself. A model can add a “no”; it cannot
          turn a failed check into a signature. The EvacLedger contract verifies the ML-DSA-87 signatures on chain and
          refuses a destination that has no proven post-quantum key.
        </p>

        <h2>What it does not stop</h2>
        <ul>
          <li>A key that is already stolen. Whoever holds it can register their own post-quantum key first.</li>
          <li>You typing an attacker&apos;s address yourself.</li>
          <li>Bugs in contract logic. Contract mode matches a few QoreChain patterns only.</li>
        </ul>

        <h2>Twin account</h2>
        <p>
          The drill never touches your account. It runs on a project-owned twin given the same kinds of weakness. Its balance
          and counterparties are not yours.
        </p>

        <h2>Contracts</h2>
        {chain ? (
          <ul>
            <li>
              EvacLedger: <a className="mono" href={addressUrl(chain.ledger)} target="_blank" rel="noreferrer">{chain.ledger}</a>
            </li>
            <li>
              Factory: <a className="mono" href={addressUrl(chain.factory)} target="_blank" rel="noreferrer">{chain.factory}</a>
            </li>
            {Object.entries(chain.transactions)
              .filter(([k]) => k.startsWith("crew-") || k === "auditors")
              .map(([k, hash]) => (
                <li key={k}>
                  {k}: <a className="mono" href={txUrl(hash)} target="_blank" rel="noreferrer">{hash}</a>
                </li>
              ))}
          </ul>
        ) : (
          <p className="dim">Not deployed yet.</p>
        )}

        <p style={{ marginTop: 40 }}>
          <Link href="/app" className="btn">
            Open Evac
          </Link>
        </p>
      </article>
    </>
  );
}
