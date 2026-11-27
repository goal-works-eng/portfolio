(function () {
  "use strict";
  const { $, el, setStatus, busy } = window.Demo;

  const SEPOLIA = "0xaa36a7";
  const CHAINS = { "0x1": "Ethereum Mainnet", "0xaa36a7": "Sepolia testnet", "0x89": "Polygon", "0x2105": "Base", "0xa": "Optimism", "0xa4b1": "Arbitrum One" };
  const EXPLORER = { "0xaa36a7": "https://sepolia.etherscan.io/tx/" };

  /* ---------- wei math with BigInt ---------- */

  const WEI = 10n ** 18n;
  function parseEth(text) {
    const s = String(text).trim();
    if (!/^\d*(\.\d{0,18})?$/.test(s) || s === "" || s === ".") return null;
    const [whole, frac = ""] = s.split(".");
    return BigInt(whole || "0") * WEI + BigInt((frac + "0".repeat(18)).slice(0, 18));
  }
  function formatEth(wei, digits = 6) {
    const neg = wei < 0n;
    const v = neg ? -wei : wei;
    const whole = v / WEI;
    const frac = (v % WEI).toString().padStart(18, "0").slice(0, digits).replace(/0+$/, "");
    return (neg ? "-" : "") + whole + (frac ? "." + frac : "");
  }
  const gwei = (wei) => (Number(wei) / 1e9).toFixed(2);
  const isAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(a);
  const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);

  /* ---------- providers: real wallet or demo mode ---------- */

  function demoProvider() {
    const address = "0x" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("");
    let balance = 1234500000000000000n; // 1.2345 ETH
    return {
      demo: true,
      async request({ method, params }) {
        await new Promise((r) => setTimeout(r, 250));
        switch (method) {
          case "eth_requestAccounts": case "eth_accounts": return [address];
          case "eth_chainId": return SEPOLIA;
          case "eth_getBalance": return "0x" + balance.toString(16);
          case "eth_gasPrice": return "0x" + (3n * 10n ** 9n).toString(16); // 3 gwei
          case "eth_estimateGas": return "0x5208"; // 21000
          case "eth_sendTransaction": {
            balance -= BigInt(params[0].value) + 21000n * 3n * 10n ** 9n;
            return "0x" + Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
          }
          case "eth_getTransactionReceipt": return { status: "0x1", blockNumber: "0x" + (6100000 + Math.floor(Math.random() * 1000)).toString(16) };
          default: throw new Error("Not supported in demo mode: " + method);
        }
      },
      on() {},
    };
  }

  const provider = window.ethereum || demoProvider();
  const state = { account: null, chainId: null, balance: null, gasPrice: null, estimate: null };
  $("#mode").textContent = provider.demo ? "Demo mode · simulated wallet" : "Browser wallet detected";
  if (provider.demo) $("#connect").textContent = "Open demo wallet";

  const status = (m, e) => setStatus($("#wallet-status"), m, e);
  const txStatus = (m, e) => setStatus($("#tx-status"), m, e);

  async function refresh() {
    if (!state.account) return renderFacts();
    try {
      state.chainId = await provider.request({ method: "eth_chainId" });
      state.balance = BigInt(await provider.request({ method: "eth_getBalance", params: [state.account, "latest"] }));
      state.gasPrice = BigInt(await provider.request({ method: "eth_gasPrice" }));
    } catch (e) {
      status("Couldn't read from the network: " + e.message, true);
    }
    renderFacts();
  }

  function renderFacts() {
    const facts = state.account ? [
      ["Address", short(state.account)],
      ["Network", CHAINS[state.chainId] || "Chain " + parseInt(state.chainId, 16)],
      ["Balance", state.balance == null ? "…" : formatEth(state.balance) + " ETH"],
      ["Gas price", state.gasPrice == null ? "…" : gwei(state.gasPrice) + " gwei"],
    ] : [["Status", "Not connected"]];
    $("#facts").replaceChildren(...facts.map(([k, v]) => el("div", null, el("span", { text: k }), el("strong", { text: v, title: k === "Address" ? state.account : null }))));
    const onSepolia = state.chainId === SEPOLIA;
    $("#sepolia").hidden = !state.account || onSepolia || provider.demo;
    $("#send").disabled = !state.account || !onSepolia || !state.estimate;
  }

  $("#connect").addEventListener("click", async (e) => {
    const button = e.currentTarget;
    busy(button, true, "Connecting…");
    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      state.account = accounts[0];
      status(provider.demo ? "Demo wallet opened (simulated, not a real account)." : "Connected. Your keys never leave the wallet; this page only sees your public address.");
      await refresh();
    } catch (err) {
      status(err.code === 4001 ? "Connection request was rejected in the wallet." : "Couldn't connect: " + err.message, true);
    } finally {
      busy(button, false);
    }
  });

  $("#sepolia").addEventListener("click", async () => {
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA }] });
    } catch (err) {
      status(err.code === 4902 ? "Sepolia isn't added to your wallet yet. Add it in the wallet's network settings." : "Couldn't switch network: " + err.message, true);
    }
  });

  provider.on("accountsChanged", (accounts) => { state.account = accounts[0] || null; state.estimate = null; refresh(); });
  provider.on("chainChanged", () => { state.estimate = null; refresh(); });

  /* ---------- transfer ---------- */

  function readForm() {
    const to = $("#to").value.trim();
    const value = parseEth($("#amount").value);
    if (!state.account) return { error: "Connect a wallet first." };
    if (!isAddress(to)) return { error: "Enter a valid 0x address (40 hex characters)." };
    if (value == null || value <= 0n) return { error: "Enter an amount greater than 0, e.g. 0.001." };
    return { to, value };
  }

  $("#to").addEventListener("input", () => { state.estimate = null; renderFacts(); });
  $("#amount").addEventListener("input", () => { state.estimate = null; renderFacts(); });

  $("#estimate").addEventListener("click", async (e) => {
    const form = readForm();
    if (form.error) return txStatus(form.error, true);
    const button = e.currentTarget;
    busy(button, true, "Estimating…");
    try {
      const tx = { from: state.account, to: form.to, value: "0x" + form.value.toString(16) };
      const gas = BigInt(await provider.request({ method: "eth_estimateGas", params: [tx] }));
      const gasPrice = state.gasPrice || BigInt(await provider.request({ method: "eth_gasPrice" }));
      const fee = gas * gasPrice;
      state.estimate = { gas, fee, total: form.value + fee };
      const enough = state.balance == null || state.balance >= state.estimate.total;
      txStatus(`Gas ${gas.toLocaleString()} × ${gwei(gasPrice)} gwei = fee ≈ ${formatEth(fee, 8)} ETH. Total ≈ ${formatEth(state.estimate.total, 8)} ETH.` +
        (enough ? "" : " Not enough balance."), !enough);
      if (state.chainId !== SEPOLIA) txStatus($("#tx-status").textContent + " Sending is only enabled on Sepolia testnet.");
    } catch (err) {
      state.estimate = null;
      txStatus("Estimate failed: " + err.message, true);
    } finally {
      busy(button, false);
      renderFacts();
    }
  });

  const activity = [];
  function renderActivity() {
    $("#activity").replaceChildren(
      el("thead", null, el("tr", null, el("th", { text: "Tx" }), el("th", { text: "To" }), el("th", { class: "num", text: "Amount" }), el("th", { text: "Status" }))),
      el("tbody", null, activity.map((a) => el("tr", null,
        el("td", null, EXPLORER[a.chainId] && !provider.demo ? el("a", { href: EXPLORER[a.chainId] + a.hash, target: "_blank", rel: "noopener", text: short(a.hash) }) : el("span", { class: "mono", text: short(a.hash) })),
        el("td", { class: "mono", text: short(a.to) }),
        el("td", { class: "num", text: formatEth(a.value) + " ETH" }),
        el("td", null, el("span", { class: "badge " + (a.status === "Confirmed" ? "good" : a.status === "Failed" ? "bad" : "warn"), text: a.status + (provider.demo ? " (simulated)" : "") }))
      )))
    );
  }

  $("#send").addEventListener("click", async (e) => {
    const form = readForm();
    if (form.error) return txStatus(form.error, true);
    if (state.chainId !== SEPOLIA) return txStatus("Switch to Sepolia testnet first.", true);
    const button = e.currentTarget;
    busy(button, true, "Confirm in wallet…");
    try {
      const hash = await provider.request({
        method: "eth_sendTransaction",
        params: [{ from: state.account, to: form.to, value: "0x" + form.value.toString(16) }],
      });
      const item = { hash, to: form.to, value: form.value, chainId: state.chainId, status: "Pending" };
      activity.unshift(item);
      renderActivity();
      txStatus("Submitted. Waiting for it to be mined…");
      for (let i = 0; i < 60; i++) {
        const receipt = await provider.request({ method: "eth_getTransactionReceipt", params: [hash] });
        if (receipt) {
          item.status = receipt.status === "0x1" ? "Confirmed" : "Failed";
          txStatus(item.status === "Confirmed" ? "Confirmed in block " + parseInt(receipt.blockNumber, 16) + "." : "The transaction failed on-chain.", item.status !== "Confirmed");
          break;
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
      renderActivity();
      state.estimate = null;
      await refresh();
    } catch (err) {
      txStatus(err.code === 4001 ? "You rejected the transaction in the wallet." : "Send failed: " + err.message, true);
    } finally {
      busy(button, false);
      renderFacts();
    }
  });

  renderFacts();
})();
