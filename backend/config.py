import os
from dotenv import load_dotenv

load_dotenv()

LATITUDE = 13.08
LONGITUDE = 80.27
WEATHER_TIMEZONE = "Asia%2FKolkata"

DEFAULT_WALLET = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
RPC_URL = "http://127.0.0.1:8545"
IPFS_HASH = "QmbWqxBEKC3P8tvbrD6Dafv1Mp6fZf2XXYoGawUXGGGvrh"
ADMIN_PRIVATE_KEY = os.getenv("ADMIN_PRIVATE_KEY")
