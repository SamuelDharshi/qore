// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {GuardedVault} from "../src/templates/GuardedVault.sol";
import {QorePQC} from "../src/QorePQC.sol";
import {LocalPqcKeys, LocalPqcVerify} from "./EvacLedger.t.sol";

/// The gate for contract mode: the patcher deploys only if these pass.
contract GuardedVaultTest is Test {
    address guardian = address(0x6A);
    address payable to = payable(address(0x70));
    GuardedVault vault;
    bytes key;

    function setUp() public {
        vm.etch(QorePQC.VERIFY, address(new LocalPqcVerify()).code);
        vm.etch(QorePQC.KEY_STATUS, address(new LocalPqcKeys()).code);
        key = new bytes(2592);
        LocalPqcKeys(QorePQC.KEY_STATUS).set(guardian, key, true);
        vault = new GuardedVault(guardian);
        vm.deal(address(vault), 2 ether);
    }

    function _sign(bytes memory message) internal view returns (bytes memory sig) {
        sig = new bytes(4627);
        bytes32 k = keccak256(key);
        bytes32 m = keccak256(message);
        assembly {
            mstore(add(sig, 0x20), k)
            mstore(add(sig, 0x40), m)
        }
    }

    function test_guardianSignatureWithdrawsOnce() public {
        bytes memory sig = _sign(vault.withdrawalMessage(to, 1 ether, 0));
        vault.withdraw(to, 1 ether, sig);
        assertEq(to.balance, 1 ether);
        vm.expectRevert(GuardedVault.BadPqcSignature.selector);
        vault.withdraw(to, 1 ether, sig);
    }

    function test_unprovenKeyRefused() public {
        bytes memory sig = _sign(vault.withdrawalMessage(to, 1 ether, 0));
        LocalPqcKeys(QorePQC.KEY_STATUS).set(guardian, key, false);
        vm.expectRevert(GuardedVault.GuardianKeyNotProven.selector);
        vault.withdraw(to, 1 ether, sig);
    }

    function test_changedAmountRefused() public {
        bytes memory sig = _sign(vault.withdrawalMessage(to, 1 ether, 0));
        vm.expectRevert(GuardedVault.BadPqcSignature.selector);
        vault.withdraw(to, 2 ether, sig);
    }

    function test_inactivePrecompileFailsClosed() public {
        bytes memory sig = _sign(vault.withdrawalMessage(to, 1 ether, 0));
        vm.etch(QorePQC.VERIFY, "");
        vm.expectRevert(GuardedVault.BadPqcSignature.selector);
        vault.withdraw(to, 1 ether, sig);
    }
}
