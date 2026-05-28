require('dotenv').config();
const express = require('express');
const { ethers } = require('ethers');

const app = express();
const PORT = process.env.PORT || 3000;

const USDC_ADDRESS = '0x3600000000000000000000000000000000000000';
let donationHistory = [];
let isAgentEnabled = true;
let totalDonated = 0;
let currentBalance = 0;

const TOGGLE_PASSWORD = process.env.TOGGLE_PASSWORD || "arc12345";
const arcProvider = new ethers.JsonRpcProvider(
  process.env.ARC_TESTNET_RPC_URL || "https://rpc.testnet.arc.network"
);

const ERC20_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

// === CONFIG ===
const RECIPIENT = '0xa7519988B2e550548A025A8021226aD4Abe337C6'; // ← Update
const DONATION_AMOUNT = 0.03;
const INTERVAL_MINUTES = 5;

async function updateBalance() {
  try {
    const provider = arcProvider;
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const contract = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, provider);
    
    const balance = await contract.balanceOf(wallet.address);
    const decimals = await contract.decimals();
    currentBalance = parseFloat(ethers.formatUnits(balance, decimals));
  } catch (e) {
    console.error("Balance fetch failed");
  }
}

async function makeDonation() {
  if (!isAgentEnabled) return;

  await updateBalance();

  try {
    const provider = arcProvider;
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const contract = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, wallet);

    const amountInUnits = ethers.parseUnits(DONATION_AMOUNT.toString(), 6);

    console.log(`💰 Sending donation of ${DONATION_AMOUNT} USDC...`);
    const tx = await contract.transfer(RECIPIENT, amountInUnits);

    const log = {
      time: new Date().toLocaleString(),
      amount: DONATION_AMOUNT,
      status: "✅ Sent",
      txHash: tx.hash
    };

    donationHistory.unshift(log);
    if (donationHistory.length > 15) donationHistory.pop();

    totalDonated += DONATION_AMOUNT;
    console.log(`✅ Donation successful: ${tx.hash}`);

  } catch (error) {
    console.error('Donation failed:', error.message);
  }
}

// === DASHBOARD ===
app.get('/', async (req, res) => {
  await updateBalance();

  res.send(`
    <html>
      <head>
        <title>Recurring Donation Agent</title>
        <meta http-equiv="refresh" content="12">
        <style>
          body { font-family: Arial, sans-serif; padding: 25px; background: #0f172a; color: #e2e8f0; }
          table { border-collapse: collapse; width: 100%; background: #1e2937; }
          th, td { padding: 12px; border: 1px solid #334155; }
          a { color: #60a5fa; }
          .stats { display: flex; gap: 20px; margin: 20px 0; flex-wrap: wrap; }
          .stat-box { background: #1e2937; padding: 18px; border-radius: 8px; flex: 1; min-width: 220px; }
          button { padding: 10px 18px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; }
        </style>
      </head>
      <body>
        <h1>❤️ Recurring Donation Agent</h1>
        <p><strong>Status:</strong> ${isAgentEnabled ? `🟢 Active - Donating every ${INTERVAL_MINUTES} minutes` : '🔴 Stopped'}</p>

        <div class="stats">
          <div class="stat-box">
            <strong>Current Balance:</strong> ${currentBalance.toFixed(4)} USDC<br>
            <strong>Total Donated:</strong> ${totalDonated.toFixed(3)} USDC
          </div>
          <div class="stat-box">
            <strong>Donations Made:</strong> ${donationHistory.length}<br>
            <strong>Next Donation:</strong> In ~${INTERVAL_MINUTES} mins
          </div>
        </div>

        <h2>Recent Donations</h2>
        <table>
          <tr><th>Time</th><th>Amount</th><th>Status</th><th>Transaction</th></tr>
          ${donationHistory.map(d => `
            <tr>
              <td>${d.time}</td>
              <td>${d.amount} USDC</td>
              <td>${d.status}</td>
              <td><a href="https://testnet.arcscan.app/tx/${d.txHash}" target="_blank">${d.txHash.substring(0,12)}...</a></td>
            </tr>
          `).join('')}
        </table>

        <div style="margin-top: 30px; padding: 20px; background: #1e2937; border-radius: 8px;">
          <h3>🔐 Admin Controls</h3>
          <form action="/toggle" method="POST">
            <input type="password" name="password" placeholder="Enter password" required style="padding:8px; width:250px;">
            <button type="submit">Toggle Agent ON/OFF</button>
          </form>
          <br>
          <form action="/force-donate" method="POST">
            <button type="submit">Force Donate Now</button>
          </form>
        </div>

        <p><small>Built for Arc Testnet • Autonomous Recurring Donations</small></p>
      </body>
    </html>
  `);
});

app.post('/toggle', express.urlencoded({ extended: true }), (req, res) => {
  if (req.body.password === TOGGLE_PASSWORD) {
    isAgentEnabled = !isAgentEnabled;
    res.send(`<h2>Agent is now ${isAgentEnabled ? 'ENABLED ❤️' : 'DISABLED'}</h2><p><a href="/">← Back</a></p>`);
  } else {
    res.send(`<h2>❌ Wrong password</h2><p><a href="/">← Try again</a></p>`);
  }
});

app.post('/force-donate', express.urlencoded({ extended: true }), async (req, res) => {
  await makeDonation();
  res.send(`<h2>✅ Manual donation triggered!</h2><p><a href="/">← Back to Dashboard</a></p>`);
});

app.listen(PORT, () => {
  console.log(`🌐 Recurring Donation Agent running at http://localhost:${PORT}`);
  makeDonation();
  setInterval(makeDonation, INTERVAL_MINUTES * 60 * 1000);
});