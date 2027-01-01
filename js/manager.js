const EVENT_KEY = "warikanLatestEvent";
const ADMIN_STATE_KEY = "warikanAdminState";
const ADMIN_FILTER_KEY = "warikanAdminFilter";

let eventData = null;
let paymentOptions = []; // 計算ページで指定された決済方法のリスト
let items = []; // { id, groupName, amount, name, paid, method }
let currentFilter = localStorage.getItem(ADMIN_FILTER_KEY) || "all";

// DOM要素
const adminEventNameEl = document.getElementById("adminEventName");
const adminMetaEl = document.getElementById("adminMeta");
const adminPaymentInfoEl = document.getElementById("adminPaymentInfo");
const progressFillEl = document.getElementById("progressFill");
const progressPeopleEl = document.getElementById("progressPeople");
const progressPercentEl = document.getElementById("progressPercent");
const statTargetEl = document.getElementById("statTarget");
const statCollectedEl = document.getElementById("statCollected");
const statRemainingEl = document.getElementById("statRemaining");
const methodBreakdownEl = document.getElementById("methodBreakdown");
const groupsContainerEl = document.getElementById("groupsContainer");
const unpaidTextEl = document.getElementById("unpaidText");
const copyUnpaidBtn = document.getElementById("copyUnpaidBtn");
const copyFeedbackEl = document.getElementById("copyFeedback");
const reloadFromCalcBtn = document.getElementById("reloadFromCalcBtn");
const resetChecksBtn = document.getElementById("resetChecksBtn");

// 計算ページの paymentMethod 文字列から決済方法の選択肢配列を作成
function parsePaymentOptions(methodStr) {
  if (!methodStr || !methodStr.trim()) {
    return ["現金", "PayPay", "銀行振込"];
  }
  const parts = methodStr
    .split(/[\/／,、・]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? [...new Set(parts)] : ["現金", "PayPay", "銀行振込"];
}

// 絞り込みタブの見た目を現在の currentFilter に合わせる
function syncFilterButtons() {
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === currentFilter);
  });
}

// 初期化
function init(forceRebuild = false) {
  syncFilterButtons();

  const rawEvent = localStorage.getItem(EVENT_KEY);
  if (!rawEvent) {
    renderEmpty();
    return;
  }

  try {
    eventData = JSON.parse(rawEvent);
  } catch {
    renderEmpty();
    return;
  }

  paymentOptions = parsePaymentOptions(eventData.paymentMethod);

  adminEventNameEl.textContent = `${eventData.eventName || "イベント"}｜集金管理`;
  adminMetaEl.textContent = `支払い担当：${eventData.payerName || "担当者"} ／ 全${eventData.totalPeople || 0}名`;

  const infoParts = [];
  if (eventData.paymentMethod) infoParts.push(`決済方法：${eventData.paymentMethod}`);
  if (eventData.paymentDue) infoParts.push(`期限：${eventData.paymentDue}まで`);
  adminPaymentInfoEl.textContent = infoParts.join(" ｜ ");

  const savedRaw = localStorage.getItem(ADMIN_STATE_KEY);
  const eventSignature = JSON.stringify({
    eventName: eventData.eventName,
    paymentMethod: eventData.paymentMethod || "",
    groups: eventData.groups,
  });

  let previousItems = [];
  if (savedRaw) {
    try {
      const saved = JSON.parse(savedRaw);
      if (Array.isArray(saved.items)) {
        previousItems = saved.items;
        // 完全に一致する場合は保存データをそのまま復元
        if (!forceRebuild && saved.signature === eventSignature) {
          items = saved.items;
          renderAll();
          return;
        }
      }
    } catch {
      // 読み込み失敗時は再生成
    }
  }

  // 計算ページの立場（グループ）×人数からチェックリストを自動生成
  // forceRebuild でない場合、同じ立場名の保存データ（名前・支払い状況・決済方法）を可能な限り引き継ぐ
  const usedPrevIds = new Set();
  items = [];
  let seq = 1;
  (eventData.groups || []).forEach((g) => {
    for (let i = 0; i < g.count; i++) {
      let prev = null;
      if (!forceRebuild) {
        prev = previousItems.find(
          (p) => p.groupName === g.name && !usedPrevIds.has(p.id)
        );
        if (prev) usedPrevIds.add(prev.id);
      }

      items.push({
        id: seq++,
        groupName: g.name,
        amount: g.perPerson,
        name: prev ? prev.name || "" : "",
        paid: prev ? Boolean(prev.paid) : false,
        method: prev ? prev.method || "" : "",
      });
    }
  });

  saveState(eventSignature);
  renderAll();
}

function saveState(signatureOverride) {
  if (!eventData) return;
  const signature =
    signatureOverride ||
    JSON.stringify({
      eventName: eventData.eventName,
      paymentMethod: eventData.paymentMethod || "",
      groups: eventData.groups,
    });
  localStorage.setItem(ADMIN_STATE_KEY, JSON.stringify({ signature, items }));
}

function renderEmpty() {
  groupsContainerEl.innerHTML = `
    <div class="empty-state">
      <p>まだ計算データがありません。</p>
      <p><a href="index.html">計算ページ</a>で合計金額と立場・人数を入力すると、ここに自動で集金リストが作られます。</p>
    </div>
  `;
  methodBreakdownEl.innerHTML = "";
  unpaidTextEl.value = "";
}

function renderAll() {
  updateSummary();
  renderGroups();
  updateUnpaidText();
}

// サマリー・進捗バー・決済方法別内訳の更新
function updateSummary() {
  const totalCount = items.length;
  const paidItems = items.filter((it) => it.paid);
  const targetAmount = items.reduce((sum, it) => sum + it.amount, 0);
  const collectedAmount = paidItems.reduce((sum, it) => sum + it.amount, 0);
  const remainingAmount = targetAmount - collectedAmount;
  const percent = totalCount > 0 ? Math.round((paidItems.length / totalCount) * 100) : 0;

  progressFillEl.style.width = `${percent}%`;
  progressPeopleEl.textContent = `${paidItems.length} / ${totalCount} 名 回収済み`;
  progressPercentEl.textContent = `${percent}%`;

  statTargetEl.textContent = `${targetAmount.toLocaleString()}円`;
  statCollectedEl.textContent = `${collectedAmount.toLocaleString()}円`;
  statRemainingEl.textContent = `${remainingAmount.toLocaleString()}円`;

  // 決済方法別の内訳を集計
  const counts = {};
  paymentOptions.forEach((opt) => {
    counts[opt] = { count: 0, amount: 0 };
  });
  let unspecifiedCount = 0;

  paidItems.forEach((it) => {
    if (it.method && counts[it.method]) {
      counts[it.method].count += 1;
      counts[it.method].amount += it.amount;
    } else if (it.method) {
      counts[it.method] = { count: 1, amount: it.amount };
    } else {
      unspecifiedCount += 1;
    }
  });

  const chips = Object.entries(counts).map(
    ([method, info]) =>
      `<span class="method-chip">${escapeHtml(method)}：<strong>${info.count}名</strong>（${info.amount.toLocaleString()}円）</span>`
  );
  if (unspecifiedCount > 0) {
    chips.push(`<span class="method-chip">方法未選択：<strong>${unspecifiedCount}名</strong></span>`);
  }
  methodBreakdownEl.innerHTML = chips.join("");
}

// グループ別チェックリスト描画
function renderGroups() {
  const filtered = items.filter((it) => {
    if (currentFilter === "unpaid") return !it.paid;
    if (currentFilter === "paid") return it.paid;
    return true;
  });

  if (filtered.length === 0) {
    groupsContainerEl.innerHTML = `<p class="diff-note empty-note">該当する項目はありません。</p>`;
    return;
  }

  // 立場ごとにグルーピング
  const grouped = {};
  filtered.forEach((it) => {
    if (!grouped[it.groupName]) grouped[it.groupName] = [];
    grouped[it.groupName].push(it);
  });

  groupsContainerEl.innerHTML = "";

  Object.entries(grouped).forEach(([groupName, groupItems]) => {
    const allInGroup = items.filter((it) => it.groupName === groupName);
    const paidInGroup = allInGroup.filter((it) => it.paid).length;

    const section = document.createElement("div");
    section.className = "group-block";

    const rowsHtml = groupItems
      .map((it) => {
        const idxInGroup = allInGroup.findIndex((x) => x.id === it.id) + 1;
        const methodsHtml = paymentOptions
          .map((opt) => {
            const checked = it.method === opt;
            return `
              <label class="method-label ${checked ? "is-selected" : ""}">
                <input type="checkbox" class="method-check" data-id="${it.id}" data-method="${escapeHtml(opt)}" ${checked ? "checked" : ""}>
                <span>${escapeHtml(opt)}</span>
              </label>
            `;
          })
          .join("");

        return `
          <div class="collector-row ${it.paid ? "is-paid" : ""}" data-id="${it.id}">
            <div class="collector-top">
              <input type="checkbox" class="collector-check" data-id="${it.id}" ${it.paid ? "checked" : ""} title="支払い済み">
              <input type="text" class="collector-name" data-id="${it.id}" value="${escapeHtml(it.name)}" placeholder="${escapeHtml(groupName)} ${idxInGroup}人目の名前メモ">
              <div class="collector-amount">${it.amount.toLocaleString()}円</div>
            </div>
            <div class="payment-methods-row">
              <span>決済：</span>
              ${methodsHtml}
            </div>
          </div>
        `;
      })
      .join("");

    section.innerHTML = `
      <div class="group-header">
        <div class="group-title">${escapeHtml(groupName)}</div>
        <div class="group-badge">${paidInGroup} / ${allInGroup.length} 名 完了</div>
      </div>
      <div class="collector-list">
        ${rowsHtml}
      </div>
    `;
    groupsContainerEl.appendChild(section);
  });

  // 支払い済みチェックボックスのイベント
  groupsContainerEl.querySelectorAll(".collector-check").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const id = Number(e.target.dataset.id);
      const target = items.find((it) => it.id === id);
      if (target) {
        target.paid = e.target.checked;
        if (!target.paid) {
          target.method = "";
        } else if (!target.method && paymentOptions.length === 1) {
          target.method = paymentOptions[0];
        }
        saveState();
        renderAll();
      }
    });
  });

  // 決済方法チェックボックスのイベント（1人につき1つ選択、外すと未選択）
  groupsContainerEl.querySelectorAll(".method-check").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const id = Number(e.target.dataset.id);
      const method = e.target.dataset.method;
      const target = items.find((it) => it.id === id);
      if (target) {
        if (e.target.checked) {
          target.method = method;
          target.paid = true;
        } else {
          target.method = "";
        }
        saveState();
        renderAll();
      }
    });
  });

  // 名前メモのイベント
  groupsContainerEl.querySelectorAll(".collector-name").forEach((input) => {
    input.addEventListener("input", (e) => {
      const id = Number(e.target.dataset.id);
      const target = items.find((it) => it.id === id);
      if (target) {
        target.name = e.target.value;
        saveState();
        updateUnpaidText();
      }
    });
  });
}

// 未払いリストのテキスト生成
function updateUnpaidText() {
  if (!eventData) return;
  const unpaid = items.filter((it) => !it.paid);
  if (unpaid.length === 0) {
    unpaidTextEl.value = `【${eventData.eventName || "イベント"}】全員の回収が完了しました！`;
    return;
  }

  const lines = [
    `【${eventData.eventName || "イベント"} 未回収リスト（計${unpaid.length}名）】`,
    ...unpaid.map((it) => {
      const label = it.name.trim() ? `${it.name.trim()}（${it.groupName}）` : `${it.groupName}（名前未入力）`;
      return `・${label}：${it.amount.toLocaleString()}円`;
    }),
  ];
  unpaidTextEl.value = lines.join("\n");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// 絞り込みタブ（選択状態も保存）
document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    currentFilter = e.target.dataset.filter;
    localStorage.setItem(ADMIN_FILTER_KEY, currentFilter);
    syncFilterButtons();
    renderGroups();
  });
});

// コピーボタン
copyUnpaidBtn.addEventListener("click", async () => {
  if (!unpaidTextEl.value) return;
  try {
    await navigator.clipboard.writeText(unpaidTextEl.value);
    copyFeedbackEl.textContent = "コピーしました！";
  } catch {
    unpaidTextEl.select();
    document.execCommand("copy");
    copyFeedbackEl.textContent = "コピーしました！";
  }
  setTimeout(() => {
    copyFeedbackEl.textContent = "";
  }, 2000);
});

// 再読み込み・リセット
reloadFromCalcBtn.addEventListener("click", () => {
  if (confirm("計算ページの最新データでリストを作り直しますか？（チェック状態と名前メモはリセットされます）")) {
    init(true);
  }
});

resetChecksBtn.addEventListener("click", () => {
  if (confirm("すべてのチェックを未払いに戻しますか？")) {
    items.forEach((it) => {
      it.paid = false;
      it.method = "";
    });
    saveState();
    renderAll();
  }
});

// ブラウザの「戻る」で戻ってきたときも最新状態を反映
window.addEventListener("pageshow", () => {
  init(false);
});

// 初期実行
init(false);
