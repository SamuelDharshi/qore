// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {QorePQC} from "./QorePQC.sol";

/// @title EvacLedger
/// @notice The on-chain record of an Evac run: ML-DSA-87-signed work orders,
/// the 2-of-3 auditor approval of a plan, and the drill rows.
///
/// Rules:
///  - authority is the ML-DSA-87 signature, never msg.sender (except recordDrill,
///    which is a log written by a registered crew key);
///  - refusals do not revert, so they leave an on-chain `Refused` event;
///  - there is no EOA admin: admin operations carry an ML-DSA-87 signature from
///    the owner console key whose hash is fixed at deployment.
contract EvacLedger {
    struct Order {
        uint8 v;
        bytes32 runId;
        bytes32 task;
        bytes32 parentHash;
        address issuer;
        address holder;
        bytes32 inputHash;
        bytes32 outputHash;
        uint256 budget;
        uint64 expiry;
        uint64 nonce;
    }

    struct Hop {
        bool exists;
        address holder;
        uint256 budget;
        uint64 expiry;
        bytes32 runId;
    }

    enum Reason {
        None,
        BadVersion,
        NotCrew,
        NoProvenKey,
        BadSignature,
        Replay,
        Expired,
        UnknownParent,
        NotHolder,
        BudgetAboveParent,
        ExpiryAboveParent,
        RunMismatch,
        Quorum,
        DestinationUnproven,
        AuditorsUnset,
        NotAdmin
    }

    bytes32 public immutable ownerKeyHash;
    uint64 public adminNonce;

    mapping(address => bool) public isCrew;
    address[3] public auditors;
    mapping(bytes32 => Hop) public hops;
    mapping(bytes32 => bool) public planApproved;
    /// Counted only for refusals that carried a valid issuer signature.
    mapping(address => uint256) public strikes;

    event HopRegistered(bytes32 indexed orderHash, bytes32 indexed runId, address indexed issuer, address holder);
    event PlanApproved(bytes32 indexed runId, bytes32 indexed planHash, address destination, uint8 signatures);
    event Refused(bytes32 indexed id, address indexed subject, Reason reason);
    event DrillRow(bytes32 indexed runId, uint8 indexed phase, bytes32 rowHash);
    event CrewKeySet(address indexed account, bool allowed);
    event AuditorsSet(address[3] auditors);

    constructor(bytes32 ownerKeyHash_) {
        require(ownerKeyHash_ != bytes32(0), "owner key hash");
        ownerKeyHash = ownerKeyHash_;
    }

    // ---- signed messages -------------------------------------------------

    function hashOrder(Order calldata order) public pure returns (bytes32) {
        return keccak256(abi.encode(order));
    }

    function orderMessage(bytes32 orderHash) public view returns (bytes memory) {
        return abi.encode("EVAC/1", block.chainid, address(this), orderHash);
    }

    function planMessage(bytes32 runId, bytes32 planHash, address destination) public view returns (bytes memory) {
        return abi.encode("EVAC/1/PLAN", block.chainid, address(this), runId, planHash, destination);
    }

    function adminMessage(bytes32 actionHash) public view returns (bytes memory) {
        return abi.encode("EVAC/1/ADMIN", block.chainid, address(this), adminNonce, actionHash);
    }

    // ---- work orders -----------------------------------------------------

    function registerHop(Order calldata order, bytes calldata sig) external returns (bool) {
        bytes32 h = hashOrder(order);
        if (order.v != 1) return _refuse(h, order.issuer, Reason.BadVersion);
        if (!isCrew[order.issuer]) return _refuse(h, order.issuer, Reason.NotCrew);
        bytes memory key = QorePQC.provenKey(order.issuer);
        if (key.length == 0) return _refuse(h, order.issuer, Reason.NoProvenKey);
        if (!QorePQC.verify(key, sig, orderMessage(h))) return _refuse(h, order.issuer, Reason.BadSignature);

        // From here on the issuer really signed this: refusals count as strikes.
        if (hops[h].exists) return _strike(h, order.issuer, Reason.Replay);
        if (order.expiry <= block.timestamp) return _strike(h, order.issuer, Reason.Expired);
        if (order.parentHash != bytes32(0)) {
            Hop storage p = hops[order.parentHash];
            if (!p.exists) return _strike(h, order.issuer, Reason.UnknownParent);
            if (p.holder != order.issuer) return _strike(h, order.issuer, Reason.NotHolder);
            if (p.runId != order.runId) return _strike(h, order.issuer, Reason.RunMismatch);
            if (order.budget > p.budget) return _strike(h, order.issuer, Reason.BudgetAboveParent);
            if (order.expiry > p.expiry) return _strike(h, order.issuer, Reason.ExpiryAboveParent);
        }

        hops[h] = Hop(true, order.holder, order.budget, order.expiry, order.runId);
        emit HopRegistered(h, order.runId, order.issuer, order.holder);
        return true;
    }

    // ---- plan approval ---------------------------------------------------

    /// @param destination where funds move, or address(0) if the plan moves none.
    /// @param sigs one slot per auditor; leave a slot empty if that auditor declined.
    function approvePlan(bytes32 runId, bytes32 planHash, address destination, bytes[3] calldata sigs)
        external
        returns (bool)
    {
        if (auditors[0] == address(0)) return _refuse(planHash, msg.sender, Reason.AuditorsUnset);
        // A destination without a proven post-quantum key is refused whatever
        // the auditors say.
        if (destination != address(0) && QorePQC.provenKey(destination).length == 0) {
            return _refuse(planHash, destination, Reason.DestinationUnproven);
        }
        bytes memory message = planMessage(runId, planHash, destination);
        uint8 good;
        for (uint256 i = 0; i < 3; i++) {
            if (sigs[i].length == 0) continue;
            bytes memory key = QorePQC.provenKey(auditors[i]);
            if (key.length != 0 && QorePQC.verify(key, sigs[i], message)) good++;
        }
        if (good < 2) return _refuse(planHash, msg.sender, Reason.Quorum);
        planApproved[planHash] = true;
        emit PlanApproved(runId, planHash, destination, good);
        return true;
    }

    // ---- drill log -------------------------------------------------------

    function recordDrill(bytes32 runId, uint8 phase, bytes32 rowHash) external returns (bool) {
        if (!isCrew[msg.sender]) return _refuse(rowHash, msg.sender, Reason.NotCrew);
        emit DrillRow(runId, phase, rowHash);
        return true;
    }

    // ---- admin (ML-DSA-87 only) ------------------------------------------

    function setCrewKey(address account, bool allowed, bytes calldata ownerKey, bytes calldata sig)
        external
        returns (bool)
    {
        bytes32 action = keccak256(abi.encode("setCrewKey", account, allowed));
        if (!_admin(action, ownerKey, sig)) return false;
        isCrew[account] = allowed;
        emit CrewKeySet(account, allowed);
        return true;
    }

    function setAuditors(address[3] calldata next, bytes calldata ownerKey, bytes calldata sig)
        external
        returns (bool)
    {
        require(next[0] != next[1] && next[1] != next[2] && next[0] != next[2], "duplicate auditor");
        require(next[0] != address(0) && next[1] != address(0) && next[2] != address(0), "zero auditor");
        bytes32 action = keccak256(abi.encode("setAuditors", next));
        if (!_admin(action, ownerKey, sig)) return false;
        auditors = next;
        emit AuditorsSet(next);
        return true;
    }

    function _admin(bytes32 action, bytes calldata ownerKey, bytes calldata sig) internal returns (bool) {
        if (keccak256(ownerKey) != ownerKeyHash || !QorePQC.verify(ownerKey, sig, adminMessage(action))) {
            emit Refused(action, msg.sender, Reason.NotAdmin);
            return false;
        }
        adminNonce++;
        return true;
    }

    function _refuse(bytes32 id, address subject, Reason reason) internal returns (bool) {
        emit Refused(id, subject, reason);
        return false;
    }

    function _strike(bytes32 id, address issuer, Reason reason) internal returns (bool) {
        strikes[issuer]++;
        return _refuse(id, issuer, reason);
    }
}
