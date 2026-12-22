import {
  CRYPTO_CARD_ISSUERS,
  CRYPTO_CARD_TYPES,
  CRYPTO_PAYMENT_METHODS,
  GOOGLE_FORM_VIEW_URL,
  computeStats,
  filterRecords,
  findSimilarPlaces,
  groupByPlace,
  type CryptoCardIssuer,
  type CryptoCardRecord,
  type CryptoCardType,
  type CryptoPaymentMethod,
  type FilterState,
} from '../lib/crypto-cards';

interface TurnstileApi {
  render(container: HTMLElement, opts: Record<string, unknown>): string;
  reset(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initCryptoCardsPage(): void {
  const root = document.getElementById('cc-app');
  if (!root) return;

  const initialEl = document.getElementById('cc-initial-data');
  let allRecords: CryptoCardRecord[] = [];
  if (initialEl?.textContent) {
    try {
      allRecords = JSON.parse(initialEl.textContent) as CryptoCardRecord[];
    } catch {
      allRecords = [];
    }
  }

  const filter: FilterState = {
    query: '',
    status: 'all',
    issuer: 'all',
    method: 'all',
  };

  let turnstileSiteKey: string | null = null;
  let turnstileEnabled = false;
  let turnstileToken = '';
  let turnstileWidgetId: string | undefined;
  let formUrl = GOOGLE_FORM_VIEW_URL;
  let lastTriggerEl: HTMLElement | null = null;

  const formState: {
    issuer: CryptoCardIssuer;
    card: CryptoCardType;
    method: CryptoPaymentMethod;
    ok: boolean;
  } = {
    issuer: 'Ether.fi',
    card: 'VISA',
    method: 'Apple Pay',
    ok: true,
  };

  const searchInput = document.getElementById('cc-search') as HTMLInputElement | null;
  const statusBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-cc-status]')];
  const issuerPillsWrap = document.getElementById('cc-issuer-pills');
  const methodPillsWrap = document.getElementById('cc-method-pills');
  const placeGrid = document.getElementById('cc-place-grid');
  const resultMeta = document.getElementById('cc-result-meta');
  const statsWrap = document.getElementById('cc-stats-body');
  const liveLabel = document.getElementById('cc-live-label');
  const openModalBtn = document.getElementById('cc-open-modal');
  const backdrop = document.getElementById('cc-modal-backdrop');
  const modal = document.getElementById('cc-modal');
  const closeModalBtn = document.getElementById('cc-modal-close');
  const cancelModalBtn = document.getElementById('cc-modal-cancel');
  const reportForm = document.getElementById('cc-report-form') as HTMLFormElement | null;
  const placeInput = document.getElementById('cc-place-input') as HTMLInputElement | null;
  const noteInput = document.getElementById('cc-note-input') as HTMLInputElement | null;
  const honeypotInput = document.getElementById('cc-website-input') as HTMLInputElement | null;
  const suggestBox = document.getElementById('cc-suggest-box');
  const turnstileBox = document.getElementById('cc-turnstile-box');
  const formErrorBox = document.getElementById('cc-form-error');
  const submitBtn = document.getElementById('cc-submit-btn') as HTMLButtonElement | null;
  const toastEl = document.getElementById('cc-toast');

  function showToast(message: string): void {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3600);
  }

  function renderFilterPills(): void {
    const stats = computeStats(allRecords);

    if (issuerPillsWrap) {
      const pillsHtml = [
        `<button type="button" class="cc-pill${filter.issuer === 'all' ? ' is-active' : ''}" data-cc-issuer="all" aria-pressed="${filter.issuer === 'all'}">全部</button>`,
        ...stats.byIssuer.map((item) => {
          const active = filter.issuer === item.label;
          const countHtml = item.total > 0 ? ` <span class="cc-pill-count">${item.total}</span>` : '';
          return `<button type="button" class="cc-pill${active ? ' is-active' : ''}" data-cc-issuer="${escapeHtml(item.label)}" aria-pressed="${active}">${escapeHtml(item.label)}${countHtml}</button>`;
        }),
      ].join('');
      issuerPillsWrap.innerHTML = `<span class="cc-pill-label">發行商</span>${pillsHtml}`;
    }

    if (methodPillsWrap) {
      const pillsHtml = [
        `<button type="button" class="cc-pill${filter.method === 'all' ? ' is-active' : ''}" data-cc-method="all" aria-pressed="${filter.method === 'all'}">全部</button>`,
        ...stats.byMethod.map((item) => {
          const active = filter.method === item.label;
          const countHtml = item.total > 0 ? ` <span class="cc-pill-count">${item.total}</span>` : '';
          return `<button type="button" class="cc-pill${active ? ' is-active' : ''}" data-cc-method="${escapeHtml(item.label)}" aria-pressed="${active}">${escapeHtml(item.label)}${countHtml}</button>`;
        }),
      ].join('');
      methodPillsWrap.innerHTML = `<span class="cc-pill-label">付款方式</span>${pillsHtml}`;
    }
  }

  function renderPlaces(): void {
    const filtered = filterRecords(allRecords, filter);
    const groups = groupByPlace(filtered);

    if (resultMeta) {
      resultMeta.textContent = `顯示 ${groups.length} 個地點 · ${filtered.length} 筆回報 · 依回報數與最近日期排序`;
    }

    if (!placeGrid) return;

    if (groups.length === 0) {
      placeGrid.innerHTML = `
        <div class="cc-empty-state" style="grid-column: 1 / -1;">
          <p>找不到符合目前搜尋或篩選條件的地點回報。</p>
          <button type="button" class="cc-btn-secondary" id="cc-reset-filters">重設全部篩選</button>
        </div>
      `;
      document.getElementById('cc-reset-filters')?.addEventListener('click', () => {
        filter.query = '';
        filter.status = 'all';
        filter.issuer = 'all';
        filter.method = 'all';
        if (searchInput) searchInput.value = '';
        syncStatusButtons();
        renderAll();
      });
      return;
    }

    placeGrid.innerHTML = groups
      .map((g) => {
        const badge =
          g.status === 'ok'
            ? '<span class="cc-status-badge is-ok">✓ 可用</span>'
            : g.status === 'fail'
              ? '<span class="cc-status-badge is-fail">✕ 不可用</span>'
              : `<span class="cc-status-badge is-partial">◐ 部分可用 ${g.okCount}/${g.reports.length}</span>`;

        const rowsHtml = g.reports
          .map((r) => {
            const statusTag = r.ok
              ? '<span class="cc-ok-tag">✓ 成功</span>'
              : '<span class="cc-fail-tag">✕ 失敗</span>';
            return `
              <li class="cc-report-row">
                <span class="cc-report-left">
                  <span class="cc-issuer-name">${escapeHtml(r.issuer)}</span>
                  <span class="cc-card-tag">${escapeHtml(r.card)}</span>
                  <span class="cc-method-text">· ${escapeHtml(r.method)}</span>
                </span>
                <span class="cc-report-right">
                  ${statusTag}
                  <span class="cc-date">${escapeHtml(r.date)}</span>
                </span>
              </li>
            `;
          })
          .join('');

        const notes = g.reports.filter((r) => r.note);
        const notesHtml =
          notes.length > 0
            ? `<div class="cc-notes">${notes
                .map((r) => {
                  const prefix = notes.length > 1 ? `<strong>${escapeHtml(r.method)}：</strong>` : '';
                  return `<div class="cc-note${r.ok ? '' : ' is-fail'}">${prefix}${escapeHtml(r.note)}</div>`;
                })
                .join('')}</div>`
            : '';

        return `
          <article class="cc-place-card">
            <div class="cc-place-head">
              <div class="cc-place-title-wrap">
                <div class="cc-place-name">${escapeHtml(g.place)}</div>
                <span class="cc-place-count">${g.reports.length} 筆回報</span>
              </div>
              ${badge}
            </div>
            <ul class="cc-report-list">${rowsHtml}</ul>
            ${notesHtml}
            <div class="cc-place-foot">
              <span>最近回報 ${escapeHtml(g.latestDate || '—')}</span>
              <span>社群回報 · 僅供參考</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderStats(): void {
    if (!statsWrap) return;
    const stats = computeStats(allRecords);
    const okPct = stats.total > 0 ? (stats.okCount / stats.total) * 100 : 0;
    const failPct = stats.total > 0 ? 100 - okPct : 0;
    const maxIssuer = Math.max(1, ...stats.byIssuer.map((i) => i.total));
    const maxMethod = Math.max(1, ...stats.byMethod.map((m) => m.total));

    const renderBars = (rows: typeof stats.byIssuer, maxVal: number) =>
      rows
        .map((row) => {
          const okW = (row.ok / maxVal) * 100;
          const failW = (row.fail / maxVal) * 100;
          const failNum = row.fail > 0 ? `<span class="cc-bar-fail-num">×${row.fail}</span>` : '';
          return `
            <div class="cc-bar-row">
              <span class="cc-bar-label" title="${escapeHtml(row.label)}">${escapeHtml(row.label)}</span>
              <div class="cc-bar-track" aria-hidden="true">
                <div class="cc-bar-ok" style="width:${okW.toFixed(1)}%"></div>
                <div class="cc-bar-fail" style="width:${failW.toFixed(1)}%"></div>
              </div>
              <span class="cc-bar-nums">${row.total}${failNum}</span>
            </div>
          `;
        })
        .join('');

    statsWrap.innerHTML = `
      <div class="cc-kpi-grid">
        <div class="cc-kpi-box">
          <span class="cc-kpi-val" data-cc-stat="total">${stats.total}</span>
          <span class="cc-kpi-label">總回報</span>
        </div>
        <div class="cc-kpi-box">
          <span class="cc-kpi-val" data-cc-stat="places">${stats.placeCount}</span>
          <span class="cc-kpi-label">地點</span>
        </div>
        <div class="cc-kpi-box">
          <span class="cc-kpi-val is-good" data-cc-stat="ok">${stats.okCount}</span>
          <span class="cc-kpi-label">可用</span>
        </div>
        <div class="cc-kpi-box">
          <span class="cc-kpi-val is-bad" data-cc-stat="fail">${stats.failCount}</span>
          <span class="cc-kpi-label">不可用</span>
        </div>
      </div>
      <p class="cc-stats-sub"><span class="cc-stats-sub-item">升級自 Google 表單「查看分析」</span> <span class="cc-stats-sub-item cc-stats-sub-latest">最近回報 <time${stats.latestDate ? ` datetime="${escapeHtml(stats.latestDate)}"` : ''}>${escapeHtml(stats.latestDate || '—')}</time></span></p>
      <div class="cc-ratio-block">
        <div class="cc-block-head">
          <span>成功／失敗比例</span>
          <span class="cc-rate-text" data-cc-stat="rate">${stats.successRate.toFixed(1)}% 成功</span>
        </div>
        <div class="cc-ratio-track" role="img" aria-label="成功 ${stats.okCount} 筆，失敗 ${stats.failCount} 筆">
          <div class="cc-ratio-ok" style="width:${okPct.toFixed(1)}%"></div>
          <div class="cc-ratio-fail" style="width:${failPct.toFixed(1)}%"></div>
        </div>
        <div class="cc-legend">
          <span><i class="cc-swatch is-good"></i>可用 ${stats.okCount}</span>
          <span><i class="cc-swatch is-bad"></i>不可用 ${stats.failCount}</span>
        </div>
      </div>
      <div class="cc-breakdown-block">
        <div class="cc-block-head">
          <span>發行商分布</span>
          <span class="cc-legend">
            <span><i class="cc-swatch is-good"></i>成功</span>
            <span><i class="cc-swatch is-bad"></i>失敗</span>
          </span>
        </div>
        <div class="cc-bar-list">${renderBars(stats.byIssuer, maxIssuer)}</div>
      </div>
      <div class="cc-breakdown-block">
        <div class="cc-block-head">
          <span>付款方式分布</span>
        </div>
        <div class="cc-bar-list">${renderBars(stats.byMethod, maxMethod)}</div>
      </div>
      <div class="cc-stats-foot">送出回報後寫回 Google 試算表，本頁統計與地點列表立即更新。</div>
    `;
  }

  function renderAll(): void {
    renderFilterPills();
    renderPlaces();
    renderStats();
  }

  function syncStatusButtons(): void {
    for (const btn of statusBtns) {
      const val = btn.dataset.ccStatus;
      const active = val === filter.status;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  searchInput?.addEventListener('input', () => {
    filter.query = searchInput.value;
    renderPlaces();
  });

  for (const btn of statusBtns) {
    btn.addEventListener('click', () => {
      const val = btn.dataset.ccStatus as FilterState['status'];
      filter.status = val || 'all';
      syncStatusButtons();
      renderPlaces();
    });
  }

  issuerPillsWrap?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cc-issuer]');
    if (!btn) return;
    filter.issuer = btn.dataset.ccIssuer || 'all';
    renderFilterPills();
    renderPlaces();
  });

  methodPillsWrap?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cc-method]');
    if (!btn) return;
    filter.method = btn.dataset.ccMethod || 'all';
    renderFilterPills();
    renderPlaces();
  });

  function renderFormChoices(): void {
    const issuerBox = document.getElementById('cc-form-issuers');
    const cardBox = document.getElementById('cc-form-cards');
    const methodBox = document.getElementById('cc-form-methods');

    if (issuerBox) {
      issuerBox.innerHTML = CRYPTO_CARD_ISSUERS.map((item) => {
        const sel = formState.issuer === item;
        return `<button type="button" class="cc-choice-btn${sel ? ' is-selected' : ''}" data-choice-issuer="${escapeHtml(item)}" aria-pressed="${sel}">${sel ? '✓ ' : ''}${escapeHtml(item)}</button>`;
      }).join('');
    }
    if (cardBox) {
      cardBox.innerHTML = CRYPTO_CARD_TYPES.map((item) => {
        const sel = formState.card === item;
        return `<button type="button" class="cc-choice-btn${sel ? ' is-selected' : ''}" data-choice-card="${escapeHtml(item)}" aria-pressed="${sel}">${sel ? '✓ ' : ''}${escapeHtml(item)}</button>`;
      }).join('');
    }
    if (methodBox) {
      methodBox.innerHTML = CRYPTO_PAYMENT_METHODS.map((item) => {
        const sel = formState.method === item;
        const label = item === '線上刷卡' ? '線上刷卡（輸入卡號）' : item;
        return `<button type="button" class="cc-choice-btn${sel ? ' is-selected' : ''}" data-choice-method="${escapeHtml(item)}" aria-pressed="${sel}">${sel ? '✓ ' : ''}${escapeHtml(label)}</button>`;
      }).join('');
    }

    const okBtn = document.getElementById('cc-res-ok');
    const failBtn = document.getElementById('cc-res-fail');
    okBtn?.classList.toggle('is-selected', formState.ok);
    okBtn?.setAttribute('aria-pressed', String(formState.ok));
    failBtn?.classList.toggle('is-selected', !formState.ok);
    failBtn?.setAttribute('aria-pressed', String(!formState.ok));
  }

  function renderTurnstileArea(): void {
    if (!turnstileBox) return;

    if (!turnstileEnabled || !turnstileSiteKey) {
      turnstileBox.innerHTML = `
        <div><strong>人機驗證設定中（Cloudflare Turnstile）</strong></div>
        <div>站內直接送出待部署環境補設 <code>TURNSTILE_SITE_KEY</code> 與 <code>TURNSTILE_SECRET_KEY</code> 後啟用。目前可先透過 <a href="${escapeHtml(formUrl)}" target="_blank" rel="noopener noreferrer">原 Google 表單回報 ↗</a>，送出後仍會同步彙整至此頁。</div>
      `;
      return;
    }

    turnstileBox.innerHTML = '<div id="cc-turnstile-widget"></div>';
    const widgetEl = document.getElementById('cc-turnstile-widget');
    if (!widgetEl) return;

    const mountWidget = () => {
      if (!window.turnstile || !turnstileSiteKey) return;
      turnstileToken = '';
      turnstileWidgetId = window.turnstile.render(widgetEl, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => {
          turnstileToken = token;
        },
        'expired-callback': () => {
          turnstileToken = '';
        },
        'error-callback': () => {
          turnstileToken = '';
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else if (!document.querySelector('script[data-cc-turnstile]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.defer = true;
      s.dataset.ccTurnstile = '1';
      s.onload = mountWidget;
      document.head.appendChild(s);
    }
  }

  function renderSuggestions(): void {
    if (!suggestBox || !placeInput) return;
    const q = placeInput.value.trim();
    if (!q) {
      suggestBox.hidden = true;
      suggestBox.innerHTML = '';
      return;
    }
    const groups = groupByPlace(allRecords);
    const matches = findSimilarPlaces(groups, q, 4);
    if (matches.length === 0) {
      suggestBox.hidden = true;
      suggestBox.innerHTML = '';
      return;
    }

    suggestBox.hidden = false;
    suggestBox.innerHTML = `
      <div class="cc-suggest-head">已有的地點，點選可避免同名異字</div>
      ${matches
        .map(
          (g) => `
          <button type="button" class="cc-suggest-item" data-suggest-place="${escapeHtml(g.place)}">
            <strong>${escapeHtml(g.place)}</strong>
            <span class="cc-suggest-meta">${g.reports.length} 筆 · ✓${g.okCount}${g.failCount ? ` / ✕${g.failCount}` : ''}</span>
          </button>
        `,
        )
        .join('')}
    `;
  }

  function showFormError(msg: string, fallbackFormLink = false): void {
    if (!formErrorBox) return;
    formErrorBox.hidden = false;
    formErrorBox.innerHTML = fallbackFormLink
      ? `${escapeHtml(msg)} <a href="${escapeHtml(formUrl)}" target="_blank" rel="noopener noreferrer">前往原 Google 表單 ↗</a>`
      : escapeHtml(msg);
  }

  function clearFormError(): void {
    if (!formErrorBox) return;
    formErrorBox.hidden = true;
    formErrorBox.textContent = '';
  }

  function openModal(trigger?: HTMLElement | null): void {
    if (!backdrop || !modal) return;
    lastTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    clearFormError();
    renderFormChoices();
    renderTurnstileArea();
    backdrop.hidden = false;
    document.body.classList.add('cc-modal-open');
    closeModalBtn?.focus();
  }

  function closeModal(): void {
    if (!backdrop) return;
    backdrop.hidden = true;
    document.body.classList.remove('cc-modal-open');
    lastTriggerEl?.focus();
  }

  openModalBtn?.addEventListener('click', () => openModal(openModalBtn));
  closeModalBtn?.addEventListener('click', closeModal);
  cancelModalBtn?.addEventListener('click', closeModal);

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      e.preventDefault();
      closeModal();
    }
  });

  document.getElementById('cc-form-issuers')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice-issuer]');
    if (!btn) return;
    formState.issuer = btn.dataset.choiceIssuer as CryptoCardIssuer;
    renderFormChoices();
  });

  document.getElementById('cc-form-cards')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice-card]');
    if (!btn) return;
    formState.card = btn.dataset.choiceCard as CryptoCardType;
    renderFormChoices();
  });

  document.getElementById('cc-form-methods')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice-method]');
    if (!btn) return;
    formState.method = btn.dataset.choiceMethod as CryptoPaymentMethod;
    renderFormChoices();
  });

  document.getElementById('cc-res-ok')?.addEventListener('click', () => {
    formState.ok = true;
    renderFormChoices();
  });

  document.getElementById('cc-res-fail')?.addEventListener('click', () => {
    formState.ok = false;
    renderFormChoices();
  });

  placeInput?.addEventListener('input', renderSuggestions);

  suggestBox?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-suggest-place]');
    if (!btn || !placeInput) return;
    placeInput.value = btn.dataset.suggestPlace || '';
    suggestBox.hidden = true;
  });

  reportForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormError();

    const place = placeInput?.value.trim() || '';
    const note = noteInput?.value.trim() || '';
    const website = honeypotInput?.value || '';

    if (!place) {
      showFormError('請填寫使用地點（例如：7-11、中油自助加油）。');
      placeInput?.focus();
      return;
    }

    if (turnstileEnabled && !turnstileToken) {
      showFormError('請先完成 Cloudflare Turnstile 人機驗證再送出。');
      return;
    }

    const snapshot = [...allRecords];
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '送出中…';
    }

    try {
      const res = await fetch('/api/crypto-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuer: formState.issuer,
          card: formState.card,
          method: formState.method,
          place,
          ok: formState.ok,
          note,
          turnstileToken,
          website,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        record?: CryptoCardRecord;
        error?: string;
        code?: string;
        formUrl?: string;
      };

      if (!res.ok || !data.ok || !data.record) {
        allRecords = snapshot;
        renderAll();
        if (data.formUrl) formUrl = data.formUrl;
        const needFormLink = res.status === 503 || res.status === 502 || data.code === 'TURNSTILE_NOT_CONFIGURED';
        showFormError(data.error || '送出失敗，請稍後再試。', needFormLink);
        if (window.turnstile && turnstileWidgetId) {
          window.turnstile.reset(turnstileWidgetId);
          turnstileToken = '';
        }
        return;
      }

      allRecords = [data.record, ...allRecords];
      renderAll();
      if (placeInput) placeInput.value = '';
      if (noteInput) noteInput.value = '';
      if (suggestBox) suggestBox.hidden = true;
      if (window.turnstile && turnstileWidgetId) {
        window.turnstile.reset(turnstileWidgetId);
        turnstileToken = '';
      }
      closeModal();
      showToast(`已新增「${data.record.place}」回報並更新社群統計！`);
    } catch {
      allRecords = snapshot;
      renderAll();
      showFormError('無法連線至回報服務，請稍後再試或改用原 Google 表單。', true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '送出回報';
      }
    }
  });

  renderAll();

  fetch('/api/crypto-cards', { headers: { Accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as {
        records?: CryptoCardRecord[];
        source?: 'live' | 'fallback';
        turnstileSiteKey?: string | null;
        turnstileEnabled?: boolean;
        formUrl?: string;
      };
      if (Array.isArray(data.records) && data.records.length > 0) {
        allRecords = data.records;
      }
      turnstileSiteKey = data.turnstileSiteKey ?? null;
      turnstileEnabled = Boolean(data.turnstileEnabled && turnstileSiteKey);
      if (data.formUrl) formUrl = data.formUrl;
      if (liveLabel) {
        liveLabel.textContent = data.source === 'live' ? '即時更新' : '快取快照';
      }
      renderAll();
    })
    .catch(() => {
      // Static fallback already rendered
    });
}

initCryptoCardsPage();
