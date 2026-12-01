// Contract mode: a deterministic scanner for QoreChain patterns, and a choice
// among FIXED, hand-written templates. No generated Solidity, ever.
export interface ContractFinding {
  id: "eoa-admin" | "fail-open-verify" | "no-possession-check" | "ecrecover";
  line: number;
  text: string;
  fix: string;
}

export interface ContractReport {
  findings: ContractFinding[];
  /** A template that replaces this contract, when one matches its interface. */
  template: "GuardedVault" | null;
  note: string;
}

export function scanContract(source: string): ContractReport {
  // Blank comments but keep newlines, so line numbers stay right.
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));
  const findings: ContractFinding[] = [];
  const at = (index: number) => code.slice(0, index).split("\n").length;
  const first = (re: RegExp) => {
    const m = re.exec(code);
    return m ? at(m.index) : undefined;
  };
  const add = (id: ContractFinding["id"], line: number | undefined, text: string, fix: string) => {
    if (line !== undefined) findings.push({ id, line, text, fix });
  };

  add(
    "eoa-admin",
    first(/msg\.sender\s*==\s*(owner|admin)\b|\bonlyOwner\b/),
    "A classical-key account is the admin.",
    "Authorise with an ML-DSA-87 signature checked by pqcVerify.",
  );
  add("ecrecover", first(/\becrecover\s*\(|\bECDSA\./), "Authorisation by ECDSA signature.", "Replace with pqcVerify.");
  const usesVerify = /pqcVerify|0x0*a01\b/i.test(code);
  if (usesVerify && !/\.length\s*(==|!=)\s*32|QorePQC\.verify/.test(code)) {
    add(
      "fail-open-verify",
      first(/pqcVerify|0x0*a01\b/i),
      "pqcVerify's return data is not length-checked: an inactive precompile returns empty data.",
      "Use QorePQC.verify, which fails closed.",
    );
  }
  if (usesVerify && !/possessionProven|\bproven\b|QorePQC\.provenKey/.test(code)) {
    add(
      "no-possession-check",
      first(/pqcVerify|0x0*a01\b/i),
      "The verifying key is not checked for proof of possession.",
      "Read the key with QorePQC.provenKey.",
    );
  }
  const vaultShaped = /function\s+withdraw\w*\s*\(\s*address/.test(code) && /receive\s*\(\)/.test(code);
  return {
    findings,
    template: findings.length && vaultShaped ? "GuardedVault" : null,
    note: findings.length
      ? "Pattern scan only. It covers QoreChain patterns and is an inventory aid, not an audit."
      : "No known pattern matched. That does not mean the contract is safe.",
  };
}
