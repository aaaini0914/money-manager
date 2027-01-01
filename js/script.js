const FORM_DRAFT_KEY = "warikanFormDraft";
const EVENT_KEY = "warikanLatestEvent";
const ADMIN_STATE_KEY = "warikanAdminState";

const PRESETS = [
  { label: "多め", value: 1.2 },
  { label: "普通", value: 1.0 },
  { label: "少なめ", value: 0.8 },
  { label: "半額", value: 0.5 },
];

// 初期状態の立場リストを返す関数（リセット時にも使用）
function createDefaultGroups() {
  return [
    { id: 1, name: "", count: 1, weight: 1.0 },
    { id: 2, name: "", count: 1, weight: 1.0 },
    { id: 3, name: "", count: 1, weight: 1.0 },
    { id: 4, name: "", count: 1, weight: 1.0 },
  ];
}

let groups = createDefaultGroups();
let nextId = 5;

const ROLE_PLACEHOLDERS = [
  "例：管理職・先輩",
  "例：一般・普通",
  "例：新卒・後輩",
  "例：運転",
];

// DOM要素
const resetAllBtn = document.getElementById("resetAllBtn");
const eventNameEl = document.getElementById("eventName");
const totalAmountEl = document.getElementById("totalAmount");
const payerNameEl = document.getElementById("payerName");
const paymentMethodEl = document.getElementById("paymentMethod");
const customPaymentWrapEl = document.getElementById("customPaymentWrap");
const customPaymentEl = document.getElementById("customPayment");
const paymentDueEl = document.getElementById("paymentDue");
const roundingModeEl = document.getElementById("roundingMode");
const totalPeopleCountEl = document.getElementById("totalPeopleCount");
const memberListEl = document.getElementById("memberList");
const addMemberBtn = document.getElementById("addMemberBtn");
const resultListEl = document.getElementById("resultList");
const collectedTotalEl = document.getElementById("collectedTotal");
const diffAmountEl = document.getElementById("diffAmount");
const diffNoteEl = document.getElementById("diffNote");
const shareTextEl = document.getElementById("shareText");
const copyBtn = document.getElementById("copyBtn");
const copyFeedbackEl = document.getElementById("copyFeedback");

// 入力内容（下書き）の保存
function saveFormDraft() {
  const draft = {
    eventName: eventNameEl.value,
    totalAmount: totalAmountEl.value,
    payerName: payerNameEl.value,
    paymentMethod: paymentMethodEl.value,
    customPayment: customPaymentEl.value,
    paymentDue: paymentDueEl.value,
    roundingMode: roundingModeEl.value,
    groups,
    nextId,
  };
  localStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draft));
}

// 入力内容（下書き）の復元
function loadFormDraft() {
  const raw = localStorage.getItem(FORM_DRAFT_KEY);
  if (!raw) return;

  try {
    const draft = JSON.parse(raw);
    if (typeof draft.eventName === "string") eventNameEl.value = draft.eventName;
    if (typeof draft.totalAmount === "string") totalAmountEl.value = draft.totalAmount;
    if (typeof draft.payerName === "string") payerNameEl.value = draft.payerName;
    if (typeof draft.paymentMethod === "string") paymentMethodEl.value = draft.paymentMethod;
    if (typeof draft.customPayment === "string") customPaymentEl.value = draft.customPayment;
    if (typeof draft.paymentDue === "string") paymentDueEl.value = draft.paymentDue;
    if (typeof draft.roundingMode === "string") roundingModeEl.value = draft.roundingMode;

    customPaymentWrapEl.style.display = paymentMethodEl.value === "その他" ? "block" : "none";

    if (Array.isArray(draft.groups) && draft.groups.length > 0) {
      groups = draft.groups;
      const maxId = groups.reduce((max, g) => Math.max(max, Number(g.id) || 0), 0);
      nextId = Math.max(Number(draft.nextId) || 1, maxId + 1);
    }
  } catch {
    // 読み込み失敗時は初期値のまま動作
  }
}

// 内容をすべてリセット
function resetAll() {
  const ok = confirm("入力内容と保存データ（幹事用ページのチェック状態を含む）をすべてリセットしますか？");
  if (!ok) return;

  // フォームを初期化
  eventNameEl.value = "";
  totalAmountEl.value = "";
  payerNameEl.value = "";
  paymentMethodEl.value = "";
  customPaymentEl.value = "";
  customPaymentWrapEl.style.display = "none";
  paymentDueEl.value = "";
  roundingModeEl.value = "round";

  // 立場リストを初期化
  groups = createDefaultGroups();
  nextId = 5;

  // 保存データを削除
  localStorage.removeItem(FORM_DRAFT_KEY);
  localStorage.removeItem(EVENT_KEY);
  localStorage.removeItem(ADMIN_STATE_KEY);

  // 再描画・再計算
  renderGroups();
  calculate();
}

// 端数処理
function applyRounding(value, mode) {
  if (mode === "exact") return Math.round(value);
  const unit = 100;
  if (mode === "ceil") return Math.ceil(value / unit) * unit;
  if (mode === "floor") return Math.floor(value / unit) * unit;
  return Math.round(value / unit) * unit; // round
}

// 決済日時のフォーマット（例：2026/12/31 18:00）
function formatDueDate(value) {
  if (!value) return "";
  const [datePart, timePart] = value.split("T");
  if (!datePart) return value;
  const formattedDate = datePart.replaceAll("-", "/");
  return timePart ? `${formattedDate} ${timePart}` : formattedDate;
}

// 立場（役職）入力UIの描画
function renderGroups() {
  memberListEl.innerHTML = "";

  groups.forEach((group, index) => {
    const row = document.createElement("div");
    row.className = "member-row";

    const placeholder = ROLE_PLACEHOLDERS[index] || `立場${index + 1}（例：途中参加）`;
    const presetHtml = PRESETS.map((p) => {
      const isActive = Math.abs(group.weight - p.value) < 0.001 ? "active" : "";
      return `<button type="button" class="preset-btn ${isActive}" data-id="${group.id}" data-weight="${p.value}">${p.label} (${p.value})</button>`;
    }).join("");

    row.innerHTML = `
      <div class="member-top">
        <input type="text" class="member-name" data-id="${group.id}" value="${escapeHtml(group.name)}" placeholder="${placeholder}">
        <div class="inline-input-wrap" title="人数">
          <input type="number" class="member-count" data-id="${group.id}" value="${group.count}" min="0" step="1" inputmode="numeric">
          <span>名</span>
        </div>
        <div class="inline-input-wrap" title="倍率">
          <span>×</span>
          <input type="number" class="member-weight" data-id="${group.id}" value="${group.weight}" min="0" step="0.1" inputmode="decimal">
        </div>
        <button type="button" class="btn btn-danger remove-btn" data-id="${group.id}" title="削除">削除</button>
      </div>
      <div class="preset-buttons">
        ${presetHtml}
      </div>
    `;
    memberListEl.appendChild(row);
  });

  bindGroupEvents();
}

// 各行のイベント登録
function bindGroupEvents() {
  memberListEl.querySelectorAll(".member-name").forEach((input) => {
    input.addEventListener("input", (e) => {
      const id = Number(e.target.dataset.id);
      const target = groups.find((g) => g.id === id);
      if (target) {
        target.name = e.target.value;
        calculate();
      }
    });
  });

  memberListEl.querySelectorAll(".member-count").forEach((input) => {
    input.addEventListener("input", (e) => {
      const id = Number(e.target.dataset.id);
      const target = groups.find((g) => g.id === id);
      if (target) {
        const val = parseInt(e.target.value, 10);
        target.count = Number.isFinite(val) && val >= 0 ? val : 0;
        calculate();
      }
    });
  });

  memberListEl.querySelectorAll(".member-weight").forEach((input) => {
    input.addEventListener("input", (e) => {
      const id = Number(e.target.dataset.id);
      const target = groups.find((g) => g.id === id);
      if (target) {
        const val = parseFloat(e.target.value);
        target.weight = Number.isFinite(val) && val >= 0 ? val : 0;
        const row = e.target.closest(".member-row");
        row.querySelectorAll(".preset-btn").forEach((btn) => {
          const btnVal = parseFloat(btn.dataset.weight);
          btn.classList.toggle("active", Math.abs(target.weight - btnVal) < 0.001);
        });
        calculate();
      }
    });
  });

  memberListEl.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = Number(e.target.dataset.id);
      const weight = parseFloat(e.target.dataset.weight);
      const target = groups.find((g) => g.id === id);
      if (target) {
        target.weight = weight;
        renderGroups();
        calculate();
      }
    });
  });

  memberListEl.querySelectorAll(".remove-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = Number(e.target.dataset.id);
      groups = groups.filter((g) => g.id !== id);
      renderGroups();
      calculate();
    });
  });
}

// 計算・結果表示・LINEテキスト生成・localStorage保存
function calculate() {
  saveFormDraft();

  const eventName = eventNameEl.value.trim() || "イベント";
  const totalAmount = Math.max(0, Math.floor(Number(totalAmountEl.value) || 0));
  const payerName = payerNameEl.value.trim() || "担当者";
  const selectedMethod = paymentMethodEl.value;
  const paymentMethod =
    selectedMethod === "その他"
      ? customPaymentEl.value.trim() || "その他"
      : selectedMethod;
  const paymentDue = formatDueDate(paymentDueEl.value);
  const mode = roundingModeEl.value;

  const totalPeople = groups.reduce((sum, g) => sum + (g.count || 0), 0);
  totalPeopleCountEl.textContent = totalPeople;

  const totalWeight = groups.reduce((sum, g) => sum + (g.count || 0) * (g.weight || 0), 0);

  if (groups.length === 0 || totalPeople === 0 || totalWeight === 0) {
    resultListEl.innerHTML = `<p class="diff-note">立場を追加し、人数と倍率を1以上に設定してください。</p>`;
    collectedTotalEl.textContent = "0円";
    diffAmountEl.textContent = "0円";
    diffNoteEl.textContent = "";
    shareTextEl.value = "";
    return;
  }

  // 1. 立場ごとの1人あたり金額を計算
  const results = groups
    .filter((g) => g.count > 0)
    .map((g, index) => {
      const rawPerPerson = (totalAmount * g.weight) / totalWeight;
      const perPerson = applyRounding(rawPerPerson, mode);
      const subtotal = perPerson * g.count;
      return {
        ...g,
        displayName: g.name.trim() || `立場${index + 1}`,
        perPerson,
        subtotal,
      };
    });

  const collected = results.reduce((sum, r) => sum + r.subtotal, 0);
  const diff = collected - totalAmount;

  // 2. UI描画
  collectedTotalEl.textContent = `${collected.toLocaleString()}円`;
  const diffLabel =
    diff === 0
      ? "0円（ぴったり）"
      : diff > 0
      ? `+${diff.toLocaleString()}円（余り）`
      : `${diff.toLocaleString()}円（不足）`;
  diffAmountEl.textContent = diffLabel;

  resultListEl.innerHTML = results
    .map(
      (r) => `
      <div class="result-item">
        <div>
          <span>${escapeHtml(r.displayName)}</span>
          <span class="result-meta">（${r.count}名）</span>
        </div>
        <div class="result-amount-wrap">
          <div class="result-amount">${r.perPerson.toLocaleString()}円 / 人</div>
          <div class="result-subtotal">小計：${r.subtotal.toLocaleString()}円</div>
        </div>
      </div>
    `
    )
    .join("");

  if (totalAmount === 0) {
    diffNoteEl.textContent = "※合計金額を入力すると各立場の1人あたり金額が計算されます。";
  } else if (diff > 0) {
    diffNoteEl.textContent = `※端数処理により${diff.toLocaleString()}円余ります（次回へ繰越・お釣り調整など）。`;
  } else if (diff < 0) {
    diffNoteEl.textContent = `※端数処理により${Math.abs(diff).toLocaleString()}円不足します（${payerName}さん負担など）。`;
  } else {
    diffNoteEl.textContent = `※合計金額とぴったり一致しています。`;
  }

  // 3. LINE用テキスト生成
  if (totalAmount === 0) {
    shareTextEl.value = "";
    return;
  }

  const lines = [
    `【${eventName} 割り勘】`,
    `合計：${totalAmount.toLocaleString()}円（計${totalPeople}名）`,
    `支払い担当：${payerName}`,
  ];
  if (paymentMethod) {
    lines.push(`決済方法：${paymentMethod}`);
  }
  if (paymentDue) {
    lines.push(`支払い期限：${paymentDue}まで`);
  }
  lines.push(
    `----------------`,
    ...results.map((r) => `・${r.displayName}：${r.perPerson.toLocaleString()}円（${r.count}名）`),
    `----------------`,
    `回収合計：${collected.toLocaleString()}円`
  );
  if (diff !== 0) {
    lines.push(diff > 0 ? `※端数+${diff.toLocaleString()}円（余り）` : `※端数${diff.toLocaleString()}円（不足）`);
  }
  lines.push(`${payerName}までお願いします！`);

  shareTextEl.value = lines.join("\n");

  // 4. 幹事用（manager.html）連携用に自動保存
  const saveData = {
    eventName,
    totalAmount,
    payerName,
    paymentMethod,
    paymentDue,
    totalPeople,
    collected,
    diff,
    groups: results.map((r) => ({
      name: r.displayName,
      count: r.count,
      weight: r.weight,
      perPerson: r.perPerson,
      subtotal: r.subtotal,
    })),
  };
  localStorage.setItem(EVENT_KEY, JSON.stringify(saveData));
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// 決済方法で「その他」を選んだときだけ自由入力欄を表示
paymentMethodEl.addEventListener("change", () => {
  customPaymentWrapEl.style.display = paymentMethodEl.value === "その他" ? "block" : "none";
  calculate();
});

// イベントリスナー
[
  eventNameEl,
  totalAmountEl,
  payerNameEl,
  customPaymentEl,
  paymentDueEl,
  roundingModeEl,
].forEach((el) => {
  el.addEventListener("input", calculate);
});

addMemberBtn.addEventListener("click", () => {
  groups.push({ id: nextId++, name: "", count: 1, weight: 1.0 });
  renderGroups();
  calculate();
});

resetAllBtn.addEventListener("click", resetAll);

copyBtn.addEventListener("click", async () => {
  if (!shareTextEl.value) return;
  try {
    await navigator.clipboard.writeText(shareTextEl.value);
    copyFeedbackEl.textContent = "コピーしました！そのままLINEに貼り付けできます。";
  } catch {
    shareTextEl.select();
    document.execCommand("copy");
    copyFeedbackEl.textContent = "コピーしました！";
  }
  setTimeout(() => {
    copyFeedbackEl.textContent = "";
  }, 2500);
});

// 初期実行
loadFormDraft();
renderGroups();
calculate();
