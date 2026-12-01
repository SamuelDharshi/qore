// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// @title QorePQC
/// @notice Fail-closed wrappers for QoreChain's post-quantum precompiles.
/// Inactive precompiles return EMPTY data instead of reverting, so every return
/// value is length-checked and anything unexpected means "no".
/// Interface adapted from qorechain/build-before-qday (QDayVault, Apache-2.0).
library QorePQC {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEY_STATUS = 0x0000000000000000000000000000000000000a02;

    uint256 internal constant PUBKEY_LENGTH = 2592;
    uint256 internal constant SIGNATURE_LENGTH = 4627;

    function verify(bytes memory pubkey, bytes memory signature, bytes memory message) internal view returns (bool) {
        if (pubkey.length != PUBKEY_LENGTH || signature.length != SIGNATURE_LENGTH) return false;
        (bool ok, bytes memory ret) = VERIFY.staticcall(
            abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pubkey, signature, message)
        );
        if (!ok || ret.length != 32) return false;
        return abi.decode(ret, (uint256)) == 1;
    }

    /// @return pubkey the account's registered key, or empty unless possession is proven.
    function provenKey(address account) internal view returns (bytes memory pubkey) {
        (bool ok, bytes memory ret) =
            KEY_STATUS.staticcall(abi.encodeWithSignature("pqcKeyStatus(address)", account));
        // head (4 words) + the length word of `pubkey`
        if (!ok || ret.length < 160) return "";
        (bool registered,, bytes memory key, bool proven) = abi.decode(ret, (bool, uint8, bytes, bool));
        if (!registered || !proven || key.length != PUBKEY_LENGTH) return "";
        return key;
    }
}
