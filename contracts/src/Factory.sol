// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

/// @title Factory
/// @notice A fixed target for contract-mode redeploys. A target-scoped EVM
/// window refuses direct contract creation, so the deployer calls this instead
/// and the creation happens inside the call (spike S3 checks this live).
contract Factory {
    event Deployed(address indexed deployer, address indexed deployed, bytes32 salt);

    error CreateFailed();

    function deploy(bytes32 salt, bytes calldata initCode) external returns (address deployed) {
        bytes32 scoped = keccak256(abi.encode(msg.sender, salt));
        bytes memory code = initCode;
        assembly {
            deployed := create2(0, add(code, 0x20), mload(code), scoped)
        }
        if (deployed == address(0)) revert CreateFailed();
        emit Deployed(msg.sender, deployed, salt);
    }
}
