const state = {
  dashboard: null,
  homeDraft: {banners: [], offers: [], widgets: []},
  activeHomeTab: 'banners'
};

const el = {
  refreshBtn: document.getElementById('refreshBtn'),
  homeEditor: document.getElementById('homeEditor'),
  homePreview: document.getElementById('homePreview'),
  addHomeItemBtn: document.getElementById('addHomeItemBtn'),
  saveHomeContentBtn: document.getElementById('saveHomeContentBtn'),
  campaignTitle: document.getElementById('campaignTitle'),
  campaignType: document.getElementById('campaignType'),
  campaignBody: document.getElementById('campaignBody'),
  createCampaignBtn: document.getElementById('createCampaignBtn'),
  campaignList: document.getElementById('campaignList'),
  loyaltyEnabled: document.getElementById('loyaltyEnabled'),
  pointsPerCurrency: document.getElementById('pointsPerCurrency'),
  referralBonus: document.getElementById('referralBonus'),
  minRedeemPoints: document.getElementById('minRedeemPoints'),
  redeemRate: document.getElementById('redeemRate'),
  saveLoyaltyBtn: document.getElementById('saveLoyaltyBtn'),
  customerRows: document.getElementById('customerRows'),
  toast: document.getElementById('toast')
};

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  setTimeout(() => el.toast.classList.add('hidden'), 2500);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function request(url, options) {
  const response = await fetch(url, {
    headers: {'Content-Type': 'application/json'},
    ...options
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
}

function withDefaults(item, type) {
  if (type === 'banners') {
    return {
      id: item.id || `banner_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: item.title || '',
      subtitle: item.subtitle || '',
      imageUrl: item.imageUrl || '',
      ctaText: item.ctaText || '',
      ctaType: item.ctaType || 'collection',
      ctaValue: item.ctaValue || 'all',
      shape: item.shape || 'wide',
      active: item.active !== false,
      priority: Number(item.priority ?? 1)
    };
  }
  if (type === 'offers') {
    return {
      id: item.id || `offer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: item.title || '',
      subtitle: item.subtitle || '',
      badge: item.badge || '',
      active: item.active !== false,
      priority: Number(item.priority ?? 1)
    };
  }
  return {
    id: item.id || `widget_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: item.title || '',
    subtitle: item.subtitle || '',
    icon: item.icon || '',
    shape: item.shape || 'pill',
    active: item.active !== false,
    priority: Number(item.priority ?? 1)
  };
}

function normalizeHomeContent(homeContent) {
  return {
    banners: (homeContent?.banners || []).map(item => withDefaults(item, 'banners')),
    offers: (homeContent?.offers || []).map(item => withDefaults(item, 'offers')),
    widgets: (homeContent?.widgets || []).map(item => withDefaults(item, 'widgets'))
  };
}

function renderCampaigns(campaigns) {
  el.campaignList.innerHTML = '';
  campaigns.forEach(item => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="list-row">
        <div>
          <strong>${escapeHtml(item.title)}</strong>
          <div>${escapeHtml(item.body)}</div>
          <span class="pill">${escapeHtml(item.type)}</span>
          <span class="pill">${item.active ? 'active' : 'inactive'}</span>
        </div>
        <div>
          <button class="secondary" data-action="toggle" data-id="${item.id}">${item.active ? 'Disable' : 'Enable'}</button>
          <button class="danger" data-action="delete" data-id="${item.id}">Delete</button>
        </div>
      </div>
    `;
    el.campaignList.appendChild(li);
  });
}

function renderCustomers(customers) {
  el.customerRows.innerHTML = '';
  customers.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(item.customerId)}</td>
      <td>${item.wishlistCount}</td>
      <td>${item.cartLines}</td>
      <td>${item.cartSubtotal}</td>
      <td>${item.points}</td>
    `;
    el.customerRows.appendChild(tr);
  });
}

function renderHomeEditor() {
  const list = state.homeDraft[state.activeHomeTab] || [];
  el.homeEditor.innerHTML = list
    .map(
      (item, idx) => `
    <article class="editor-item" data-item-index="${idx}">
      <div class="editor-item-head">
        <strong>${state.activeHomeTab.slice(0, -1)} #${idx + 1}</strong>
        <div class="editor-item-actions">
          <button class="tiny danger" data-home-action="remove" data-item-index="${idx}">Remove</button>
        </div>
      </div>

      <div class="form-grid">
        <label>Title
          <input data-field="title" data-item-index="${idx}" value="${escapeHtml(item.title)}" />
        </label>
        <label>Priority
          <input type="number" min="1" step="1" data-field="priority" data-item-index="${idx}" value="${Number(item.priority || 1)}" />
        </label>
      </div>

      <label>Subtitle
        <input data-field="subtitle" data-item-index="${idx}" value="${escapeHtml(item.subtitle || '')}" />
      </label>

      ${
        state.activeHomeTab === 'banners'
          ? `
      <label>Image URL
        <input data-field="imageUrl" data-item-index="${idx}" value="${escapeHtml(item.imageUrl || '')}" />
      </label>
      <div class="form-grid">
        <label>CTA Text
          <input data-field="ctaText" data-item-index="${idx}" value="${escapeHtml(item.ctaText || '')}" />
        </label>
        <label>CTA Type
          <select data-field="ctaType" data-item-index="${idx}">
            <option value="collection" ${item.ctaType === 'collection' ? 'selected' : ''}>Collection</option>
            <option value="product" ${item.ctaType === 'product' ? 'selected' : ''}>Product</option>
            <option value="url" ${item.ctaType === 'url' ? 'selected' : ''}>URL</option>
          </select>
        </label>
      </div>
      <div class="form-grid">
        <label>CTA Value
          <input data-field="ctaValue" data-item-index="${idx}" value="${escapeHtml(item.ctaValue || '')}" />
        </label>
        <label>Shape
          <select data-field="shape" data-item-index="${idx}">
            <option value="wide" ${item.shape === 'wide' ? 'selected' : ''}>Wide</option>
            <option value="square" ${item.shape === 'square' ? 'selected' : ''}>Square</option>
            <option value="pill" ${item.shape === 'pill' ? 'selected' : ''}>Pill</option>
          </select>
        </label>
      </div>
      `
          : ''
      }

      ${
        state.activeHomeTab === 'offers'
          ? `
      <label>Badge
        <input data-field="badge" data-item-index="${idx}" value="${escapeHtml(item.badge || '')}" />
      </label>
      `
          : ''
      }

      ${
        state.activeHomeTab === 'widgets'
          ? `
      <div class="form-grid">
        <label>Icon Name
          <input data-field="icon" data-item-index="${idx}" value="${escapeHtml(item.icon || '')}" />
        </label>
        <label>Shape
          <select data-field="shape" data-item-index="${idx}">
            <option value="wide" ${item.shape === 'wide' ? 'selected' : ''}>Wide</option>
            <option value="square" ${item.shape === 'square' ? 'selected' : ''}>Square</option>
            <option value="pill" ${item.shape === 'pill' ? 'selected' : ''}>Pill</option>
          </select>
        </label>
      </div>
      `
          : ''
      }

      <label class="toggle-row">
        <input type="checkbox" data-field="active" data-item-index="${idx}" ${item.active ? 'checked' : ''} />
        Active
      </label>
    </article>
  `
    )
    .join('');
}

function renderHomePreview() {
  const activeBanners = [...state.homeDraft.banners]
    .filter(item => item.active !== false)
    .sort((a, b) => Number(a.priority || 999) - Number(b.priority || 999));
  const activeOffers = [...state.homeDraft.offers]
    .filter(item => item.active !== false)
    .sort((a, b) => Number(a.priority || 999) - Number(b.priority || 999));
  const activeWidgets = [...state.homeDraft.widgets]
    .filter(item => item.active !== false)
    .sort((a, b) => Number(a.priority || 999) - Number(b.priority || 999));

  el.homePreview.innerHTML = `
    <div class="preview-phone">
      <div class="preview-head">Agritura Home</div>

      <div class="preview-sec-title">Banners</div>
      <div class="preview-row scroll">
        ${
          activeBanners.length
            ? activeBanners
                .map(
                  banner => `
          <article class="preview-banner ${escapeHtml(banner.shape || 'wide')}">
            ${
              banner.imageUrl
                ? `<img src="${escapeHtml(banner.imageUrl)}" alt="${escapeHtml(banner.title)}" />`
                : ''
            }
            <div class="preview-overlay">
              <strong>${escapeHtml(banner.title)}</strong>
              <span>${escapeHtml(banner.subtitle || '')}</span>
            </div>
          </article>
        `
                )
                .join('')
            : '<p class="empty-note">No active banners</p>'
        }
      </div>

      <div class="preview-sec-title">Offers</div>
      <div class="preview-row scroll">
        ${
          activeOffers.length
            ? activeOffers
                .map(
                  offer => `
          <article class="preview-offer">
            <strong>${escapeHtml(offer.title)}</strong>
            <span>${escapeHtml(offer.subtitle || '')}</span>
            ${offer.badge ? `<em>${escapeHtml(offer.badge)}</em>` : ''}
          </article>
        `
                )
                .join('')
            : '<p class="empty-note">No active offers</p>'
        }
      </div>

      <div class="preview-sec-title">Widgets</div>
      <div class="preview-row scroll">
        ${
          activeWidgets.length
            ? activeWidgets
                .map(
                  widget => `
          <article class="preview-widget ${escapeHtml(widget.shape || 'pill')}">
            <strong>${escapeHtml(widget.title)}</strong>
            <span>${escapeHtml(widget.subtitle || '')}</span>
          </article>
        `
                )
                .join('')
            : '<p class="empty-note">No active widgets</p>'
        }
      </div>
    </div>
  `;
}

function renderDashboard(data) {
  state.dashboard = data;
  state.homeDraft = normalizeHomeContent(data.homeContent);

  el.loyaltyEnabled.value = String(data.loyaltyProgram.enabled);
  el.pointsPerCurrency.value = data.loyaltyProgram.pointsPerCurrency;
  el.referralBonus.value = data.loyaltyProgram.referralBonus;
  el.minRedeemPoints.value = data.loyaltyProgram.minRedeemPoints;
  el.redeemRate.value = data.loyaltyProgram.redeemRate;

  renderCampaigns(data.pushCampaigns);
  renderCustomers(data.customers);
  renderHomeEditor();
  renderHomePreview();
}

async function loadDashboard() {
  const data = await request('/api/admin/dashboard');
  renderDashboard(data);
}

function addHomeItem() {
  const type = state.activeHomeTab;
  state.homeDraft[type].push(withDefaults({}, type));
  renderHomeEditor();
  renderHomePreview();
}

el.refreshBtn.onclick = () => loadDashboard();

document.querySelector('.segmented').onclick = event => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const tab = target.dataset.homeTab;
  if (!tab) return;
  state.activeHomeTab = tab;
  document.querySelectorAll('[data-home-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.homeTab === tab);
  });
  renderHomeEditor();
};

el.addHomeItemBtn.onclick = addHomeItem;

el.homeEditor.oninput = event => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const itemIndexRaw = target.dataset.itemIndex;
  const field = target.dataset.field;
  if (itemIndexRaw == null || !field) return;
  const itemIndex = Number(itemIndexRaw);
  const current = state.homeDraft[state.activeHomeTab][itemIndex];
  if (!current) return;

  if (target instanceof HTMLInputElement && target.type === 'checkbox') {
    current[field] = target.checked;
  } else if (field === 'priority') {
    const next = Number(target.value || 1);
    current[field] = Number.isFinite(next) ? Math.max(1, next) : 1;
  } else {
    current[field] = target.value;
  }

  renderHomePreview();
};

el.homeEditor.onclick = event => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const action = target.dataset.homeAction;
  if (action !== 'remove') return;

  const itemIndex = Number(target.dataset.itemIndex);
  state.homeDraft[state.activeHomeTab].splice(itemIndex, 1);
  renderHomeEditor();
  renderHomePreview();
};

el.saveHomeContentBtn.onclick = async () => {
  try {
    await request('/api/admin/home-content', {
      method: 'PUT',
      body: JSON.stringify({
        banners: state.homeDraft.banners,
        offers: state.homeDraft.offers,
        widgets: state.homeDraft.widgets
      })
    });
    toast('Home content saved');
    await loadDashboard();
  } catch (error) {
    toast(`Home content save failed: ${error.message}`);
  }
};

el.createCampaignBtn.onclick = async () => {
  await request('/api/admin/push-campaigns', {
    method: 'POST',
    body: JSON.stringify({
      title: el.campaignTitle.value,
      type: el.campaignType.value,
      body: el.campaignBody.value,
      active: true
    })
  });
  toast('Campaign created');
  el.campaignTitle.value = '';
  el.campaignBody.value = '';
  await loadDashboard();
};

el.campaignList.onclick = async e => {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  const id = target.dataset.id;
  const action = target.dataset.action;
  if (!id || !action) return;

  if (action === 'delete') {
    await request(`/api/admin/push-campaigns/${id}`, {method: 'DELETE'});
    toast('Campaign deleted');
  }

  if (action === 'toggle') {
    const campaign = state.dashboard.pushCampaigns.find(item => item.id === id);
    await request(`/api/admin/push-campaigns/${id}`, {
      method: 'PUT',
      body: JSON.stringify({active: !campaign.active})
    });
    toast('Campaign updated');
  }

  await loadDashboard();
};

el.saveLoyaltyBtn.onclick = async () => {
  await request('/api/admin/loyalty-program', {
    method: 'PUT',
    body: JSON.stringify({
      enabled: el.loyaltyEnabled.value === 'true',
      pointsPerCurrency: Number(el.pointsPerCurrency.value || 0),
      referralBonus: Number(el.referralBonus.value || 0),
      minRedeemPoints: Number(el.minRedeemPoints.value || 0),
      redeemRate: Number(el.redeemRate.value || 1)
    })
  });
  toast('Loyalty config saved');
  await loadDashboard();
};

loadDashboard().catch(error => {
  toast(`Failed to load dashboard: ${error.message}`);
});
