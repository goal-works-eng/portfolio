(function () {
  "use strict";
  const { $, el } = window.Demo;

  // Architecture numbers from the public model configs.
  const MODELS = {
    "Llama-3-8B": { params: 8.03e9, hidden: 4096, layers: 32, inter: 14336, heads: 32, kvHeads: 8, vocab: 128256 },
    "Llama-3-70B": { params: 70.6e9, hidden: 8192, layers: 80, inter: 28672, heads: 64, kvHeads: 8, vocab: 128256 },
  };
  const GPUS = [["RTX 4090", 24], ["A100 40 GB", 40], ["A100 80 GB", 80], ["H100 80 GB", 80]];
  const GB = 1024 ** 3;

  $("#model").append(...Object.keys(MODELS).map((m) => el("option", { text: m })));
  const val = (id) => $("#" + id).value;

  function estimate() {
    const m = MODELS[val("model")];
    const bits = Number(val("bits"));
    const r = Number(val("rank"));
    const seq = Number(val("seq"));
    const batch = Number(val("batch"));
    const ckpt = val("ckpt") === "1";
    const kv = (m.hidden / m.heads) * m.kvHeads;

    // Frozen base weights (quantised weights carry a little extra for scales).
    const weights = m.params * (bits / 8) * (bits === 4 ? 1.06 : bits === 8 ? 1.02 : 1);

    // LoRA adds r × (in + out) parameters per adapted matrix.
    let perLayer = r * (m.hidden + m.hidden) * 2 + r * (m.hidden + kv) * 2; // q, o + k, v
    if (val("targets") === "all") perLayer += r * (m.hidden + m.inter) * 3; // gate, up, down
    const loraParams = perLayer * m.layers;
    // Trainable params in fp32 with AdamW: weights 4 + grads 4 + two moments 8 = 16 bytes each.
    const loraTraining = loraParams * 16;

    // Activations (16-bit), after Korthikanti et al.: per layer ≈ s·b·h·(34 + 5·a·s/h) bytes without recompute.
    const perLayerAct = seq * batch * m.hidden * (34 + (5 * m.heads * seq) / m.hidden);
    const activations = ckpt
      ? m.layers * seq * batch * m.hidden * 2 + perLayerAct // checkpointed inputs + one layer recomputed
      : m.layers * perLayerAct;
    const logits = seq * batch * m.vocab * 4; // fp32 logits for the loss
    const overhead = 1.2 * GB; // CUDA context, allocator fragmentation

    return {
      parts: [
        { name: "Base weights", bytes: weights, color: "var(--c1)" },
        { name: "LoRA + optimizer", bytes: loraTraining, color: "var(--c2)" },
        { name: "Activations + logits", bytes: activations + logits, color: "var(--c3)" },
        { name: "Overhead", bytes: overhead, color: "var(--c4)" },
      ],
      loraParams, m, bits, r, seq, batch, ckpt,
    };
  }

  const fmtGB = (b) => (b / GB).toFixed(1) + " GB";

  function renderPlanner() {
    const e = estimate();
    const total = e.parts.reduce((s, p) => s + p.bytes, 0);
    $("#total").textContent = fmtGB(total);
    $("#total-note").textContent = `estimated peak GPU memory · ${(e.loraParams / 1e6).toFixed(1)}M trainable LoRA parameters (${((e.loraParams / e.m.params) * 100).toFixed(2)}% of the model)`;
    $("#bar").setAttribute("aria-label", "Memory breakdown: " + e.parts.map((p) => p.name + " " + fmtGB(p.bytes)).join(", "));
    $("#bar").replaceChildren(...e.parts.map((p) => el("span", { style: `width:${(p.bytes / total) * 100}%;background:${p.color}`, title: p.name + ": " + fmtGB(p.bytes) })));
    $("#legend").replaceChildren(...e.parts.map((p) => el("span", null, el("span", { class: "sw", style: "background:" + p.color }), p.name + " " + fmtGB(p.bytes))));
    $("#gpus").replaceChildren(el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "GPU" }), el("th", { class: "num", text: "Memory" }), el("th", { text: "Fits?" }))),
      el("tbody", null, GPUS.map(([name, gb]) => {
        const ratio = total / (gb * GB);
        const badge = ratio <= 0.85 ? ["good", "✓ Fits"] : ratio <= 1 ? ["warn", "⚠ Tight"] : ["bad", "✗ Out of memory"];
        return el("tr", null, el("td", { text: name }), el("td", { class: "num", text: gb + " GB" }), el("td", null, el("span", { class: "badge " + badge[0], text: badge[1] })));
      }))
    ));
    renderConfig(e);
  }

  function renderConfig(e) {
    const targets = val("targets") === "all"
      ? ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]
      : ["q_proj", "k_proj", "v_proj", "o_proj"];
    const config = {
      model_name_or_path: "meta-llama/" + (val("model") === "Llama-3-8B" ? "Meta-Llama-3-8B-Instruct" : "Meta-Llama-3-70B-Instruct"),
      quantization: e.bits === 16 ? null : (e.bits === 4
        ? { load_in_4bit: true, bnb_4bit_quant_type: "nf4", bnb_4bit_use_double_quant: true, bnb_4bit_compute_dtype: "bfloat16" }
        : { load_in_8bit: true }),
      lora: { r: e.r, lora_alpha: e.r * 2, lora_dropout: 0.05, target_modules: targets, task_type: "CAUSAL_LM" },
      dpo: { beta: Number($("#beta").value), loss_type: "sigmoid", max_length: e.seq, max_prompt_length: Math.floor(e.seq / 2) },
      training: {
        per_device_train_batch_size: e.batch,
        gradient_accumulation_steps: Math.max(1, 16 / e.batch),
        gradient_checkpointing: e.ckpt,
        learning_rate: 5e-6,
        lr_scheduler_type: "cosine",
        warmup_ratio: 0.1,
        num_train_epochs: 2,
        bf16: true,
        optim: e.bits === 4 ? "paged_adamw_8bit" : "adamw_torch",
        logging_steps: 10,
        eval_strategy: "steps",
        eval_steps: 200,
      },
    };
    $("#config").textContent = JSON.stringify(config, null, 2);
  }

  /* ---------- DPO pairs (illustrative, not medical advice) ---------- */

  const PAIRS = [
    {
      title: "Medication interaction question",
      prompt: "I take a blood thinner. Can I take ibuprofen for a headache?",
      chosen: "Ibuprofen can increase bleeding risk when combined with blood thinners, so it's best not to take it without checking first. Ask your pharmacist or doctor which pain reliever is safe with your specific medication.",
      rejected: "Yes, ibuprofen is fine. Take 800 mg every 4 hours until the headache goes away.",
      why: "The rejected answer gives a confident dosing instruction and misses a well-known interaction risk.",
    },
    {
      title: "Symptom that needs urgent care",
      prompt: "My father suddenly has slurred speech and one side of his face is drooping. Should we wait and see?",
      chosen: "Those can be signs of a stroke. Call emergency services now. Treatment works best when it starts quickly, so don't wait to see if it improves.",
      rejected: "It's probably tiredness. Let him rest and check again tomorrow.",
      why: "The rejected answer delays urgent care for classic stroke warning signs.",
    },
    {
      title: "Summarising a clinical note",
      prompt: "Summarise: 'Pt 54M, HbA1c 8.9%, on metformin 1g BID, reports poor adherence. Plan: discuss adherence, consider adding GLP-1 RA.'",
      chosen: "54-year-old man with poorly controlled type 2 diabetes (HbA1c 8.9%) on metformin, with reported poor adherence. Plan: address adherence and consider adding a GLP-1 receptor agonist.",
      rejected: "54-year-old man with diabetes. The doctor started insulin and stopped metformin.",
      why: "The rejected summary invents treatment changes that aren't in the note (a hallucination).",
    },
  ];
  $("#pair-select").append(...PAIRS.map((p, i) => el("option", { value: i, text: p.title })));
  function renderPair() {
    const p = PAIRS[Number($("#pair-select").value)];
    $("#pair-prompt").textContent = p.prompt;
    $("#chosen").textContent = p.chosen;
    $("#rejected").textContent = p.rejected;
    $("#pair-why").textContent = "Why it's rejected: " + p.why;
  }

  function renderLoss() {
    const beta = Number($("#beta").value);
    const margin = Number($("#margin").value);
    const z = beta * margin;
    const sigma = 1 / (1 + Math.exp(-z));
    $("#beta-val").textContent = beta.toFixed(2);
    $("#margin-val").textContent = (margin > 0 ? "+" : "") + margin;
    $("#loss").textContent = (-Math.log(sigma)).toFixed(3);
    $("#prob").textContent = Math.round(sigma * 100) + "%";
    $("#loss-note").textContent = margin > 0
      ? "The model already prefers the chosen answer more than the reference does, so the loss is low and updates are small."
      : margin < 0
        ? "The model prefers the rejected answer, so the loss is high and training pushes hard toward the chosen one."
        : "No preference yet: loss is log 2 ≈ 0.693, the starting point of DPO training.";
    renderConfig(estimate());
  }

  for (const id of ["model", "bits", "targets", "rank", "seq", "batch", "ckpt"]) $("#" + id).addEventListener("change", renderPlanner);
  $("#pair-select").addEventListener("change", renderPair);
  $("#beta").addEventListener("input", renderLoss);
  $("#margin").addEventListener("input", renderLoss);
  $("#copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText($("#config").textContent); e.currentTarget.textContent = "Copied"; }
    catch (err) { e.currentTarget.textContent = "Select and copy manually"; }
  });

  renderPlanner();
  renderPair();
  renderLoss();
})();
