const sectionConfig = {
  banners: {
    title: 'Home Banners',
    fields: ['title', 'subtitle', 'imageUrl', 'ctaText', 'ctaType', 'ctaValue', 'shape', 'priority']
  },
  offers: {
    title: 'Home Offers',
    fields: ['title', 'subtitle', 'badge', 'priority']
  },
  widgets: {
    title: 'Home Widgets',
    fields: ['title', 'subtitle', 'icon', 'shape', 'priority']
  }
};

const state = {
  shop: '',
  activeSection: 'banners',
  homeContent: {banners: [], offers: [], widgets: []}
};

const statusEl = document.getElementById('status');
const sectionTitleEl = document.getElementById('section-title');
const listEl = document.getElementById('list');
const addFormEl = document.getElementById('add-form');
const shopBadgeEl = document.getElementById('shop-badge');

function showStatus(text, type = '') {
  statusEl.className = `status ${type}`.trim();
  statusEl.textContent = text;
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Request failed');
  }
  return payload;
}

function renderTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    const section = tab.dataset.section;
    tab.classList.toggle('active', section === state.activeSection);
    tab.onclick = () => {
      state.activeSection = section;
      render();
    };
  });
}

function createInput(field, value) {
  if (field === 'active') {
    const wrap = document.createElement('label');
    wrap.className = 'check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = value !== false;
    input.dataset.field = field;
    wrap.append(input, document.createTextNode('Active'));
    return wrap;
  }

  const label = document.createElement('label');
  label.className = 'field';
  const span = document.createElement('span');
  span.textContent = field;

  let input;
  if (field === 'shape' && state.activeSection === 'banners') {
    input = document.createElement('select');
    ['wide', 'square', 'pill'].forEach(option => {
      const el = document.createElement('option');
      el.value = option;
      el.textContent = option;
      if ((value || 'wide') === option) {
        el.selected = true;
      }
      input.appendChild(el);
    });
  } else if (field === 'shape' && state.activeSection === 'widgets') {
    input = document.createElement('select');
    ['pill', 'wide', 'square'].forEach(option => {
      const el = document.createElement('option');
      el.value = option;
      el.textContent = option;
      if ((value || 'pill') === option) {
        el.selected = true;
      }
      input.appendChild(el);
    });
  } else {
    input = document.createElement('input');
    input.type = field === 'priority' ? 'number' : 'text';
    input.value = value ?? '';
  }

  input.dataset.field = field;
  label.append(span, input);
  return label;
}

function readFields(container) {
  const out = {};
  container.querySelectorAll('[data-field]').forEach(el => {
    const key = el.dataset.field;
    if (el.type === 'checkbox') {
      out[key] = Boolean(el.checked);
      return;
    }
    out[key] = key === 'priority' ? Number(el.value || 0) : String(el.value || '');
  });
  return out;
}

async function onDelete(section, id) {
  await request(`/api/control-center/${encodeURIComponent(section)}/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  await loadData();
  showStatus('Item deleted', 'ok');
}

async function onSaveItem(section, id, container) {
  const values = readFields(container);
  await request(`/api/control-center/${encodeURIComponent(section)}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(values)
  });
  await loadData();
  showStatus('Item saved', 'ok');
}

function renderList() {
  listEl.innerHTML = '';
  const section = state.activeSection;
  const items = state.homeContent[section] || [];

  if (!items.length) {
    const empty = document.createElement('article');
    empty.className = 'card';
    empty.textContent = `No ${section} configured.`;
    listEl.appendChild(empty);
    return;
  }

  items.forEach(item => {
    const card = document.createElement('article');
    card.className = 'card';

    const head = document.createElement('div');
    head.className = 'card-head';

    const title = document.createElement('h3');
    title.textContent = item.title || item.id;

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'card-save';
    saveBtn.textContent = 'Save';

    const delBtn = document.createElement('button');
    delBtn.className = 'danger';
    delBtn.textContent = 'Delete';

    actions.append(saveBtn, delBtn);
    head.append(title, actions);
    card.append(head);

    const fieldsWrap = document.createElement('div');
    fieldsWrap.className = 'fields';

    const allFields = [...sectionConfig[section].fields, 'active'];
    allFields.forEach(field => {
      fieldsWrap.appendChild(createInput(field, item[field]));
    });

    saveBtn.onclick = async () => {
      try {
        showStatus('Saving item...');
        await onSaveItem(section, item.id, fieldsWrap);
      } catch (error) {
        showStatus(error.message, 'error');
      }
    };

    delBtn.onclick = async () => {
      try {
        showStatus('Deleting item...');
        await onDelete(section, item.id);
      } catch (error) {
        showStatus(error.message, 'error');
      }
    };

    card.append(fieldsWrap);
    listEl.append(card);
  });
}

function renderAddForm() {
  addFormEl.innerHTML = '';
  const section = state.activeSection;
  const fieldsWrap = document.createElement('div');
  fieldsWrap.className = 'fields';

  const defaults = {
    active: true,
    priority: 1,
    shape: section === 'widgets' ? 'pill' : 'wide'
  };

  [...sectionConfig[section].fields, 'active'].forEach(field => {
    fieldsWrap.appendChild(createInput(field, defaults[field]));
  });

  const addBtn = document.createElement('button');
  addBtn.type = 'submit';
  addBtn.textContent = `Add ${section.slice(0, -1)}`;

  addFormEl.append(fieldsWrap, addBtn);
  addFormEl.onsubmit = async event => {
    event.preventDefault();
    try {
      showStatus(`Adding ${section.slice(0, -1)}...`);
      const body = readFields(fieldsWrap);
      await request(`/api/control-center/${encodeURIComponent(section)}`, {
        method: 'POST',
        body: JSON.stringify(body)
      });
      await loadData();
      showStatus('Item added', 'ok');
    } catch (error) {
      showStatus(error.message, 'error');
    }
  };
}

function render() {
  renderTabs();
  sectionTitleEl.textContent = sectionConfig[state.activeSection].title;
  renderList();
  renderAddForm();
}

async function loadData() {
  const payload = await request('/api/control-center');
  state.homeContent = payload.homeContent || {banners: [], offers: [], widgets: []};
  render();
}

async function init() {
  try {
    showStatus('Loading session...');
    const session = await request('/api/session');
    state.shop = session.shop;
    shopBadgeEl.textContent = session.shop;
    await loadData();
    showStatus('Ready', 'ok');
  } catch (error) {
    showStatus(error.message, 'error');
  }
}

document.getElementById('reload-btn').onclick = async () => {
  try {
    showStatus('Reloading data...');
    await loadData();
    showStatus('Reloaded', 'ok');
  } catch (error) {
    showStatus(error.message, 'error');
  }
};

document.getElementById('save-all-btn').onclick = async () => {
  try {
    showStatus('Saving all sections...');
    await request('/api/control-center', {
      method: 'PUT',
      body: JSON.stringify(state.homeContent)
    });
    await loadData();
    showStatus('All sections saved', 'ok');
  } catch (error) {
    showStatus(error.message, 'error');
  }
};

init();
