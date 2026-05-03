import { ethers } from "hardhat";
import fs from "node:fs";

async function deployContract(name) {
  const Factory = await ethers.getContractFactory(name);
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log(`${name} deployed to: ${address}`);
  return address;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying CIVITAS contracts with account:", deployer.address);

  const addresses = {
    GreenCoin: await deployContract("GreenCoin"),
    SolarVerification: await deployContract("SolarVerification"),
    SubsidyRegistry: await deployContract("SubsidyRegistry"),
  };

  fs.writeFileSync("deployedAddress.json", JSON.stringify(addresses, null, 2));
  console.log("Addresses saved to deployedAddress.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
