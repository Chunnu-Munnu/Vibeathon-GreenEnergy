import { network } from "hardhat";
import assert from "node:assert/strict";

async function assertRejects(promise) {
  try {
    await promise;
  } catch {
    return;
  }
  assert.fail("Expected transaction to revert");
}

describe("CIVITAS contracts", function () {
  let ethers;
  let household;
  let attacker;

  beforeEach(async function () {
    ({ ethers } = await network.create());
    [, household, attacker] = await ethers.getSigners();
  });

  describe("GreenCoin", function () {
    it("prevents a caller from burning another wallet without allowance", async function () {
      const GreenCoin = await ethers.getContractFactory("GreenCoin");
      const greenCoin = await GreenCoin.deploy();
      await greenCoin.waitForDeployment();

      await greenCoin.mint(household.address, 100n);

      await assertRejects(
        greenCoin.connect(attacker).burnFrom(household.address, 1n)
      );

      assert.equal((await greenCoin.balanceOf(household.address)).toString(), "100");
    });

    it("allows approved burnFrom calls", async function () {
      const GreenCoin = await ethers.getContractFactory("GreenCoin");
      const greenCoin = await GreenCoin.deploy();
      await greenCoin.waitForDeployment();

      await greenCoin.mint(household.address, 100n);
      await greenCoin.connect(household).approve(attacker.address, 40n);
      await greenCoin.connect(attacker).burnFrom(household.address, 25n);

      assert.equal((await greenCoin.balanceOf(household.address)).toString(), "75");
    });
  });

  describe("SolarVerification", function () {
    it("only lets the owner store verification records", async function () {
      const SolarVerification = await ethers.getContractFactory("SolarVerification");
      const solarVerification = await SolarVerification.deploy();
      await solarVerification.waitForDeployment();

      await assertRejects(
        solarVerification
          .connect(attacker)
          .storeVerification(household.address, 12n, 123456n, "ipfs://fake", true)
      );

      await solarVerification.storeVerification(
        household.address,
        12n,
        123456n,
        "ipfs://real",
        true
      );

      const record = await solarVerification.getVerification(0n);
      assert.equal(record.household, household.address);
      assert.equal(record.kwh.toString(), "12");
      assert.equal(record.ipfsHash, "ipfs://real");
      assert.equal(record.isValid, true);
    });
  });
});
