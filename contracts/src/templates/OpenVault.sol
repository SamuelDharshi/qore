// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

/// Intentionally vulnerable sample for contract mode's scanner. Never deploy with value.
/// Flaws: EOA admin, pqcVerify return data not length-checked, and no
/// possessionProven check.
contract OpenVault {
    address public owner;

    constructor() payable {
        owner = msg.sender;
    }

    receive() external payable {}

    function withdraw(address payable to, uint256 amount) external {
        require(msg.sender == owner, "not owner");
        (bool ok,) = to.call{value: amount}("");
        require(ok, "send failed");
    }

    function withdrawSigned(address payable to, uint256 amount, bytes calldata key, bytes calldata sig) external {
        (bool ok, bytes memory ret) = address(0x0a01).staticcall(
            abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", key, sig, abi.encode(to, amount))
        );
        // fails OPEN: an inactive precompile returns ok with empty data
        require(ok && (ret.length == 0 || abi.decode(ret, (bool))), "bad signature");
        (bool sent,) = to.call{value: amount}("");
        require(sent, "send failed");
    }
}
