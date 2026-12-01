// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {QorePQC} from "../QorePQC.sol";

/// The fixed replacement template for OpenVault. Hand-written; the crew only
/// selects it and supplies `guardian`. Pattern adapted from
/// qorechain/build-before-qday QDayVault (Apache-2.0).
contract GuardedVault {
    address public immutable guardian;
    uint256 public nonce;

    event Withdrawn(address indexed to, uint256 amount, uint256 nonce);

    error GuardianKeyNotProven();
    error BadPqcSignature();
    error TransferFailed();

    constructor(address guardian_) payable {
        require(guardian_ != address(0), "guardian");
        guardian = guardian_;
    }

    receive() external payable {}

    function withdrawalMessage(address to, uint256 amount, uint256 nonce_) public view returns (bytes memory) {
        return abi.encode("EVAC/1/VAULT", block.chainid, address(this), to, amount, nonce_);
    }

    function withdraw(address payable to, uint256 amount, bytes calldata sig) external {
        bytes memory key = QorePQC.provenKey(guardian);
        if (key.length == 0) revert GuardianKeyNotProven();
        uint256 n = nonce;
        if (!QorePQC.verify(key, sig, withdrawalMessage(to, amount, n))) revert BadPqcSignature();
        nonce = n + 1;
        emit Withdrawn(to, amount, n);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
