import json
import os

from web3 import Web3

from config import ADMIN_PRIVATE_KEY, RPC_URL

VERIFICATION_ABI = [
    {
        "inputs": [
            {"internalType": "address", "name": "household", "type": "address"},
            {"internalType": "uint256", "name": "kwh", "type": "uint256"},
            {"internalType": "uint256", "name": "timestamp", "type": "uint256"},
            {"internalType": "string", "name": "ipfsHash", "type": "string"},
            {"internalType": "bool", "name": "isValid", "type": "bool"},
        ],
        "name": "storeVerification",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function",
    }
]

w3 = Web3(Web3.HTTPProvider(RPC_URL))
ACCOUNT_ADDRESS = None

if ADMIN_PRIVATE_KEY:
    try:
        ACCOUNT_ADDRESS = w3.eth.account.from_key(ADMIN_PRIVATE_KEY).address
        print(f"Blockchain admin: {ACCOUNT_ADDRESS}")
    except Exception as exc:
        print(f"Could not load ADMIN_PRIVATE_KEY: {exc}")
else:
    print("ADMIN_PRIVATE_KEY missing; blockchain logging is disabled.")

try:
    contracts_path = os.path.join("..", "Blockchain", "deployedAddress.json")
    with open(contracts_path, "r", encoding="utf-8") as deployed:
        CONTRACTS = json.load(deployed)
except Exception:
    CONTRACTS = {}
    print("deployedAddress.json not found; blockchain logging will be skipped.")


def log_on_chain(household: str, power_watts: float, timestamp: int, ipfs_hash: str, is_valid: bool):
    if not CONTRACTS.get("SolarVerification") or not ACCOUNT_ADDRESS:
        return None

    try:
        contract = w3.eth.contract(address=CONTRACTS["SolarVerification"], abi=VERIFICATION_ABI)
        nonce = w3.eth.get_transaction_count(ACCOUNT_ADDRESS)
        generation_units = int(max(power_watts, 0) * 1000)
        tx = contract.functions.storeVerification(
            Web3.to_checksum_address(household),
            generation_units,
            int(timestamp),
            ipfs_hash,
            is_valid,
        ).build_transaction(
            {
                "from": ACCOUNT_ADDRESS,
                "nonce": nonce,
                "gas": 2_000_000,
                "gasPrice": w3.to_wei("50", "gwei"),
            }
        )
        signed_tx = w3.eth.account.sign_transaction(tx, ADMIN_PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        return w3.to_hex(tx_hash)
    except Exception as exc:
        print(f"On-chain logging failed: {exc}")
        return None
