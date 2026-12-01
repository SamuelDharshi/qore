# Evidence

Rows are appended by `pnpm spike`. Nothing here is typed by hand.

| Spike | Result | Detail | Block | Time (UTC) |
|---|---|---|---|---|
| S1 (eth_call, not yet from a contract) | PASS | good=true tampered=false gas=311780; layout pqcVerify(bytes pubkey[2592], bytes sig[4627], bytes message) | 10750748 | 2026-11-25T21:35:32.885Z |
| S1 (from a contract) | PASS | EvacLedger verified owner ML-DSA-87 signatures and crew keys on chain: setCrewKey x3 and setAuditors accepted. auditors tx 0x223f4758f0957611bde4a333f952d9c32f71a3db002c72e7ab360bec7919005f ; ledger 0x6cc8671806456a1de3ffb523d3dacb49857d075c | 11104506 | 2026-12-01T19:27:05.0005556Z |
| S3 | PASS | window A4A3C3909A72C8CA72F67114751A6551CBE8E398BED3A9D3A79672B5C7D0DD65; outside target refused: Missing or invalid parameters. Double check you have provided the correct parameters. ; factory create success 0x79a37e38a632012ab640a16e78d5237f109bf2874dabeff17b696f812b405aa3 | 11104555 | 2026-12-01T19:28:17.258Z |
| S2 | FAIL | link E572E474F78D8D46F4588AEF5C319B41E061903DE0839ECDE9A1C47C799C1139; allowed E1A2A5CC315129285A0477492C378933F29A7DB831708FCBC308BF2A4B9710C8 code 0; overspend 0AE3228CF33912D0DC96C5B230F8AA740998107F29EC67CEB28C6DA18A7F659A included code 0  | 11104573 | 2026-12-01T19:28:44.167Z |
| S5 | PASS | twin qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx: window + authz grant FD37AC9F140B1277961C1DF7EE4EBA0B564EB415A41695E7B74B4DD61BC8B1FE | 11104581 | 2026-12-01T19:28:55.864Z |
| S6 | PASS | classical-only send: admission-rejected code 20 tx-bytes-hash C9E67A04781FC53D6E54D4B57A5F833EF1D992EFC9F102BA7E77CF1067B1BE98 account qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx has a registered PQC key and must include the hybrid signature extension (hybrid mode: required): hybrid PQC signature required | 11104587 | 2026-12-01T19:29:03.957Z |
| S7 (create only; withdrawal path unverified) | PASS | create C7C23286912365CBE8BC3C17C2752DEBD25BD49A37A86BFA6F0587EEDAC292D2; events [{"type":"pqc_verify","attributes":[{"key":"address","value":"qor14fflxvy95uvtcm80s7kkzj6fhlk9ter9jca29w","index":true},{"key":"key_type","value":"hybrid","index":true},{"key":"algorithm_id","value":"dilithium5","index":true},{"key":"hybrid_mode","value":"required","index":true},{"key":"status","value":"algorithm_active","index":true}]},{"type":"pqc_hybrid_verify","attributes":[{"key":"address","value":"qor14fflxvy95uvtcm80s7kkzj6fhlk9ter9jca29w","index":true},{"key":"algorithm_id","value":"dilithium5","index":true},{"key":"status","value":"verified","index":true}]},{"type":"ai_anomaly_check", | 11104610 | 2026-12-01T19:29:37.253Z |
| S2 | PASS | link F82038A85B8093E799D8FBA35B49A4CB254BBB490338E527020BB64F53B93961; allowed 03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE code 0; overspend 4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D included code 0 per-tx limit 200000uqor exceeded (attempted 900000): spending limit exceeded | 11104651 | 2026-12-01T19:30:36.205Z |

## Other generated reports

- [DRILL.md](DRILL.md): before/after drill on the twin, every row with a tx hash or an admission record.
- [E2E.md](E2E.md): live crew run and the planted-note run, with on-chain anchoring.
- Windows (scoped to EvacLedger and Factory): inventory F66722D4451E227119AFADDEA6BDA1F01E478832F0598AFE4981B19AF42D1C36, planner 61C1CB0CF6AA0DD45ACDEB2141272666335E1FE33C9C50C4C64E4048A1995B1B, drill 67383A2CBCE1A510A8C06160048CACF5AEAE7DD33D89CA6603D70F642ECEB8A6, patcher 6254711BCC9E814BF83A9D52732327676B1783C2BE3D5686FE05140668EA59E0.
- The S2 row marked FAIL is real history: the spike looked for the wrong signal. The later PASS row has the fixed check.
