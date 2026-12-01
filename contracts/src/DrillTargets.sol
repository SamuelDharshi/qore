// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

/// Test-only targets for the drill on a twin account. They hold testnet value
/// that was deliberately sent to them; neither is part of the product's trust.

contract DrillToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    function mint(uint256 amount) external {
        require(amount <= 1000 ether, "too much");
        balanceOf[msg.sender] += amount;
        emit Transfer(address(0), msg.sender, amount);
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }
}

/// What an attacker's "claim" button looks like: it just keeps what it is sent.
contract DrillSink {
    event Drained(address indexed from, uint256 value);

    function claim() external payable {
        emit Drained(msg.sender, msg.value);
    }

    receive() external payable {
        emit Drained(msg.sender, msg.value);
    }
}
