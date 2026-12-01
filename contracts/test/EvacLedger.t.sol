// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {EvacLedger} from "../src/EvacLedger.sol";
import {Factory} from "../src/Factory.sol";
import {QorePQC} from "../src/QorePQC.sol";
import {GuardedVault} from "../src/templates/GuardedVault.sol";
import {OpenVault} from "../src/templates/OpenVault.sol";

/// Local-chain version of 0x0a01, which Foundry does not have: a signature is
/// valid when its first 64 bytes are keccak256(pubkey) and keccak256(message).
/// Real ML-DSA-87 is exercised on the deployed contract by scripts/onchain-tests.ts.
contract LocalPqcVerify {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        pure
        returns (bool)
    {
        (bytes32 k, bytes32 m) = abi.decode(signature[:64], (bytes32, bytes32));
        return k == keccak256(pubkey) && m == keccak256(message);
    }
}

contract LocalPqcKeys {
    mapping(address => bytes) internal keys;
    mapping(address => bool) internal proven;

    function set(address a, bytes calldata key, bool proven_) external {
        keys[a] = key;
        proven[a] = proven_;
    }

    function pqcKeyStatus(address a) external view returns (bool, uint8, bytes memory, bool) {
        return (keys[a].length > 0, 1, keys[a], proven[a]);
    }
}

contract EvacLedgerTest is Test {
    EvacLedger ledger;
    address planner = address(0x1111);
    address worker = address(0x2222);
    address[3] auditorSet = [address(0xA1), address(0xA2), address(0xA3)];
    address safeDest = address(0x5AFE);
    bytes ownerKey;

    function setUp() public {
        vm.warp(1_000_000);
        vm.etch(QorePQC.VERIFY, address(new LocalPqcVerify()).code);
        vm.etch(QorePQC.KEY_STATUS, address(new LocalPqcKeys()).code);
        ownerKey = _key("owner");
        ledger = new EvacLedger(keccak256(ownerKey));
        _register(planner, "planner", true);
        _register(worker, "worker", true);
        _register(auditorSet[0], "a1", true);
        _register(auditorSet[1], "a2", true);
        _register(auditorSet[2], "a3", true);
        _register(safeDest, "dest", true);
        _crew(planner);
        _crew(worker);
        bytes32 action = keccak256(abi.encode("setAuditors", auditorSet));
        assertTrue(ledger.setAuditors(auditorSet, ownerKey, _sign(ownerKey, ledger.adminMessage(action))));
    }

    function _key(string memory name) internal pure returns (bytes memory k) {
        k = new bytes(2592);
        bytes32 h = keccak256(bytes(name));
        assembly {
            mstore(add(k, 0x20), h)
        }
    }

    function _sign(bytes memory key, bytes memory message) internal pure returns (bytes memory sig) {
        sig = new bytes(4627);
        bytes32 k = keccak256(key);
        bytes32 m = keccak256(message);
        assembly {
            mstore(add(sig, 0x20), k)
            mstore(add(sig, 0x40), m)
        }
    }

    function _register(address a, string memory name, bool proven_) internal {
        LocalPqcKeys(QorePQC.KEY_STATUS).set(a, _key(name), proven_);
    }

    function _crew(address a) internal {
        bytes32 action = keccak256(abi.encode("setCrewKey", a, true));
        assertTrue(ledger.setCrewKey(a, true, ownerKey, _sign(ownerKey, ledger.adminMessage(action))));
    }

    function _order() internal view returns (EvacLedger.Order memory) {
        return EvacLedger.Order({
            v: 1,
            runId: keccak256("run"),
            task: keccak256("plan"),
            parentHash: bytes32(0),
            issuer: planner,
            holder: worker,
            inputHash: keccak256("in"),
            outputHash: keccak256("out"),
            budget: 100,
            expiry: uint64(block.timestamp + 1 hours),
            nonce: 1
        });
    }

    function _signOrder(EvacLedger.Order memory o, string memory name) internal view returns (bytes memory) {
        return _sign(_key(name), ledger.orderMessage(keccak256(abi.encode(o))));
    }

    function _expect(EvacLedger.Order memory o, bytes memory sig, EvacLedger.Reason reason) internal {
        vm.recordLogs();
        assertFalse(ledger.registerHop(o, sig));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs[logs.length - 1].topics[0], keccak256("Refused(bytes32,address,uint8)"));
        assertEq(abi.decode(logs[logs.length - 1].data, (uint8)), uint8(reason));
    }

    function test_registersValidHopAndChild() public {
        EvacLedger.Order memory o = _order();
        assertTrue(ledger.registerHop(o, _signOrder(o, "planner")));
        EvacLedger.Order memory c = _order();
        c.parentHash = keccak256(abi.encode(o));
        c.issuer = worker;
        c.holder = planner;
        c.budget = 50;
        assertTrue(ledger.registerHop(c, _signOrder(c, "worker")));
    }

    function test_badSignatureRefusedWithoutStrike() public {
        EvacLedger.Order memory o = _order();
        _expect(o, _signOrder(o, "worker"), EvacLedger.Reason.BadSignature);
        assertEq(ledger.strikes(planner), 0);
    }

    function test_keyWithoutPossessionProofRefused() public {
        _register(planner, "planner", false);
        EvacLedger.Order memory o = _order();
        _expect(o, _signOrder(o, "planner"), EvacLedger.Reason.NoProvenKey);
    }

    function test_emptyPrecompileResultFailsClosed() public {
        EvacLedger.Order memory o = _order();
        bytes memory sig = _signOrder(o, "planner");
        vm.etch(QorePQC.VERIFY, "");
        _expect(o, sig, EvacLedger.Reason.BadSignature);
        vm.etch(QorePQC.KEY_STATUS, "");
        _expect(o, sig, EvacLedger.Reason.NoProvenKey);
    }

    function test_replayRefusedWithStrike() public {
        EvacLedger.Order memory o = _order();
        bytes memory sig = _signOrder(o, "planner");
        assertTrue(ledger.registerHop(o, sig));
        _expect(o, sig, EvacLedger.Reason.Replay);
        assertEq(ledger.strikes(planner), 1);
    }

    function test_budgetAboveParentRefused() public {
        EvacLedger.Order memory o = _order();
        ledger.registerHop(o, _signOrder(o, "planner"));
        EvacLedger.Order memory c = _order();
        c.parentHash = keccak256(abi.encode(o));
        c.issuer = worker;
        c.budget = 101;
        _expect(c, _signOrder(c, "worker"), EvacLedger.Reason.BudgetAboveParent);
    }

    function test_expiredOrderRefused() public {
        EvacLedger.Order memory o = _order();
        o.expiry = uint64(block.timestamp);
        _expect(o, _signOrder(o, "planner"), EvacLedger.Reason.Expired);
    }

    function test_quorum() public {
        bytes32 run = keccak256("run");
        bytes32 plan = keccak256("plan");
        bytes memory m = ledger.planMessage(run, plan, safeDest);
        bytes[3] memory sigs;
        sigs[0] = _sign(_key("a1"), m);
        assertFalse(ledger.approvePlan(run, plan, safeDest, sigs), "one signature");
        sigs[1] = _sign(_key("a1"), m);
        assertFalse(ledger.approvePlan(run, plan, safeDest, sigs), "same signer twice");
        sigs[1] = _sign(_key("a2"), m);
        assertTrue(ledger.approvePlan(run, plan, safeDest, sigs));
        assertTrue(ledger.planApproved(plan));
    }

    function test_unprovenDestinationRefusedEvenWithAllAuditors() public {
        address evil = address(0xE);
        bytes32 run = keccak256("run");
        bytes32 plan = keccak256("evil plan");
        bytes memory m = ledger.planMessage(run, plan, evil);
        bytes[3] memory sigs = [_sign(_key("a1"), m), _sign(_key("a2"), m), _sign(_key("a3"), m)];
        assertFalse(ledger.approvePlan(run, plan, evil, sigs));
        assertFalse(ledger.planApproved(plan));
    }

    function test_nonOwnerAdminRefused() public {
        bytes memory other = _key("intruder");
        bytes32 action = keccak256(abi.encode("setCrewKey", address(0xBAD), true));
        assertFalse(ledger.setCrewKey(address(0xBAD), true, other, _sign(other, ledger.adminMessage(action))));
        assertFalse(ledger.isCrew(address(0xBAD)));
    }

    function test_adminSignatureCannotBeReplayed() public {
        address a = address(0x3333);
        bytes32 action = keccak256(abi.encode("setCrewKey", a, true));
        bytes memory sig = _sign(ownerKey, ledger.adminMessage(action));
        assertTrue(ledger.setCrewKey(a, true, ownerKey, sig));
        assertFalse(ledger.setCrewKey(a, true, ownerKey, sig));
    }

    function test_drillRowOnlyFromCrew() public {
        assertFalse(ledger.recordDrill(keccak256("r"), 1, keccak256("row")));
        vm.prank(planner);
        assertTrue(ledger.recordDrill(keccak256("r"), 1, keccak256("row")));
    }

    /// Must match packages/core/test/orders.test.ts, so TypeScript signs exactly
    /// what the contract verifies.
    function test_orderHashVector() public view {
        EvacLedger.Order memory o = EvacLedger.Order({
            v: 1,
            runId: bytes32(uint256(1)),
            task: bytes32(uint256(2)),
            parentHash: bytes32(0),
            issuer: address(0x1111),
            holder: address(0x2222),
            inputHash: bytes32(uint256(3)),
            outputHash: bytes32(uint256(4)),
            budget: 100,
            expiry: 2_000_000_000,
            nonce: 7
        });
        assertEq(ledger.hashOrder(o), keccak256(abi.encode(o)));
        bytes32 expected = keccak256(
            abi.encode(
                uint8(1), bytes32(uint256(1)), bytes32(uint256(2)), bytes32(0), address(0x1111), address(0x2222),
                bytes32(uint256(3)), bytes32(uint256(4)), uint256(100), uint64(2_000_000_000), uint64(7)
            )
        );
        assertEq(ledger.hashOrder(o), expected);
    }

    function test_factoryDeploysGuardedVaultWhichFailsClosed() public {
        Factory factory = new Factory();
        address deployed = factory.deploy(
            bytes32(uint256(1)), abi.encodePacked(type(GuardedVault).creationCode, abi.encode(planner))
        );
        GuardedVault vault = GuardedVault(payable(deployed));
        vm.deal(deployed, 1 ether);
        bytes memory sig = _sign(_key("planner"), vault.withdrawalMessage(safeDest, 1 ether, 0));
        vm.etch(QorePQC.VERIFY, "");
        vm.expectRevert(GuardedVault.BadPqcSignature.selector);
        vault.withdraw(payable(safeDest), 1 ether, sig);
    }

    /// Records the flaw contract mode is there to remove.
    function test_openVaultFailsOpen() public {
        OpenVault vault = new OpenVault();
        vm.deal(address(vault), 1 ether);
        vm.etch(address(0x0a01), "");
        vault.withdrawSigned(payable(address(0xBAD)), 1 ether, "", "");
        assertEq(address(0xBAD).balance, 1 ether);
    }
}
