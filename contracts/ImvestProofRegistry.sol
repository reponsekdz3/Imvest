// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Imvest Proof Registry
/// @notice Append-only SHA-256 fingerprints of public asset-record versions.
/// @dev Not a payment, custody, token issuance, asset title or investment contract.
contract ImvestProofRegistry {
    struct Proof {
        bytes32 recordHash;
        uint64 blockNumber;
        uint64 timestamp;
        address issuer;
    }
    address public owner;
    address public pendingOwner;
    bool public paused;
    uint256 public proofCount;
    mapping(bytes32 => Proof) private proofs;

    event ProofAnchored(bytes32 indexed proofId, bytes32 indexed recordHash, address indexed issuer, uint64 blockNumber, uint64 timestamp);
    event OwnershipTransferStarted(address indexed currentOwner, address indexed pendingOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event PauseChanged(bool paused);

    error Unauthorized();
    error InvalidAddress();
    error InvalidProof();
    error ProofAlreadyExists();
    error ContractPaused();
    error NoPendingOwnershipTransfer();

    modifier onlyOwner() { if (msg.sender != owner) revert Unauthorized(); _; }
    modifier whenNotPaused() { if (paused) revert ContractPaused(); _; }

    constructor() {
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }
    function anchorProof(bytes32 proofId, bytes32 recordHash) external onlyOwner whenNotPaused {
        if (proofId == bytes32(0) || recordHash == bytes32(0)) revert InvalidProof();
        if (proofs[proofId].recordHash != bytes32(0)) revert ProofAlreadyExists();
        proofs[proofId] = Proof({
            recordHash: recordHash,
            blockNumber: uint64(block.number),
            timestamp: uint64(block.timestamp),
            issuer: msg.sender
        });
        proofCount += 1;
        emit ProofAnchored(proofId, recordHash, msg.sender, uint64(block.number), uint64(block.timestamp));
    }
    function verifyProof(bytes32 proofId, bytes32 recordHash) external view returns (bool) {
        return recordHash != bytes32(0) && proofs[proofId].recordHash == recordHash;
    }
    function getProof(bytes32 proofId) external view returns (Proof memory) { return proofs[proofId]; }
    function pause() external onlyOwner { paused = true; emit PauseChanged(true); }
    function unpause() external onlyOwner { paused = false; emit PauseChanged(false); }
    /// @notice Two-step transfer; production ownership should be a hardware-secured multisig.
    function transferOwnership(address nextOwner) external onlyOwner {
        if (nextOwner == address(0) || nextOwner == owner) revert InvalidAddress();
        pendingOwner = nextOwner;
        emit OwnershipTransferStarted(owner, nextOwner);
    }
    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NoPendingOwnershipTransfer();
        address previousOwner = owner;
        owner = msg.sender;
        pendingOwner = address(0);
        emit OwnershipTransferred(previousOwner, msg.sender);
    }
}
